"""Bancada do áudio (P14): monta as misturas com gabarito.

    python3 -I gerar.py MATERIAL SAIDA [extra]

MATERIAL: pasta do baixar.sh. Em SAIDA: casos/<id>.wav (o que o app recebe: 44,1 kHz, estéreo, 16 bits),
vozes/<voz>.wav (a voz limpa e seca de cada caso, mesmo tamanho, para o SI-SDR) e casos.json (o gabarito).
extra: só as vozes e o ruído de fora da amostra (validação; nada disso entrou na calibração da régua 3).
Tudo com semente fixa: rodar de novo dá os mesmos arquivos.
"""
import json
import os
import sys
import wave

import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve, resample_poly

TAXA = 44100
NIVEL_VOZ = -26.0  # dBFS da fala ativa
SNRS = [25, 20, 15, 10, 5, 0, -5]
# Sala sintética: (nome, RT60 em s, som direto − reverberação em dB, posição no gabarito: maior = melhor)
SALAS = [('leve', 0.4, 8.0, 3), ('medio', 0.7, 2.0, 2), ('forte', 1.0, -3.0, 1), ('distante', 1.5, -8.0, 0)]

VOZES = [  # (nome, arquivo, música usada com ela)
    ('v1-homem', '5703-47212-0000.hq.ogg', 'Kevin_MacLeod_-_Vibe_Ace.hq.ogg'),
    ('v2-mulher', '198-209-0000.hq.ogg', 'Hungarian_Dance_number_5_-_Allegro_in_F_sharp_minor_(string_orchestra).hq.ogg'),
    ('v3-homem', '3436-172162-0000.hq.ogg', 'admiralbob77_-_Choice_-_Drum-bass.hq.ogg'),
    ('v4-48k', 'clean_freesound_33711.wav', 'Hungarian_Dance_number_5_-_Allegro_in_F_sharp_minor_(string_orchestra).hq.ogg'),
]
# Fora da amostra (extra): vozes do CMU ARCTIC (3 frases juntas) e ruído real de cozinha
VOZES_EXTRA = [
    ('e1-arctic-aew', ['cmu_arctic_us_aew_a0001.wav', 'cmu_arctic_us_aew_a0002.wav', 'cmu_arctic_us_aew_a0003.wav'],
     'admiralbob77_-_Choice_-_Drum-bass.hq.ogg'),
    ('e2-arctic-axb', ['cmu_arctic_us_axb_a0004.wav', 'cmu_arctic_us_axb_a0005.wav', 'cmu_arctic_us_axb_a0006.wav'],
     'Kevin_MacLeod_-_Vibe_Ace.hq.ogg'),
]
COZINHA = 'doing_the_dishes.wav'
PASSARO = '456440__inspectorj__bird-whistling-robin-single-13.hq.ogg'


def ler(caminho):
    x, taxa = sf.read(caminho, always_2d=True, dtype='float64')
    x = x.T
    if x.shape[0] == 1:
        x = np.vstack([x, x])
    if taxa != TAXA:
        from math import gcd
        g = gcd(taxa, TAXA)
        x = resample_poly(x, TAXA // g, taxa // g, axis=1)
    return x


def escrever(caminho, x):
    y = np.clip(np.round(x.T * 32767), -32768, 32767).astype('<i2')
    with wave.open(caminho, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes(y.tobytes())


def potencia_ativa(v):
    """Potência média só nos quadros de 20 ms com fala (até 35 dB abaixo do quadro mais forte)."""
    m = v.mean(axis=0)
    q = int(0.02 * TAXA)
    n = len(m) // q
    e = (m[:n * q].reshape(n, q) ** 2).mean(axis=1)
    lim = e.max() * 10 ** (-3.5)
    return e[e > lim].mean(), np.repeat(e > lim, q)


def db(p):
    return 10 * np.log10(p + 1e-20)


def rosa(n, rng):
    """Ruído rosa (1/f) estéreo, canais independentes."""
    r = []
    for _ in range(2):
        f = np.fft.rfft(rng.standard_normal(n))
        k = np.arange(len(f))
        k[0] = 1
        r.append(np.fft.irfft(f / np.sqrt(k), n))
    return np.array(r)


def sala(rt60, drr, rng):
    """Resposta da sala: som direto (1) + cauda que cai 60 dB em rt60, com energia drr dB abaixo do direto."""
    n = int(rt60 * 1.3 * TAXA)
    t = np.arange(n) / TAXA
    h = np.zeros((2, n))
    ini = int(0.003 * TAXA)
    for c in range(2):
        cauda = rng.standard_normal(n) * np.exp(-6.908 * t / rt60)
        cauda[:ini] = 0
        h[c] = cauda * np.sqrt(10 ** (-drr / 10) / np.sum(cauda ** 2))
        h[c, 0] = 1.0
    return h


def convoluir(v, h):
    return np.array([fftconvolve(v[c], h[c])[:v.shape[1]] for c in range(2)])


def recortar(fundo, n, ini=0):
    while fundo.shape[1] < ini + n:
        fundo = np.hstack([fundo, fundo])
    return fundo[:, ini:ini + n]


def no_nivel(fundo, p_voz, snr, mascara=None):
    p = (fundo ** 2).mean() if mascara is None else (fundo[:, mascara] ** 2).mean()
    return fundo * np.sqrt(p_voz * 10 ** (-snr / 10) / p)


def envelope(ativo, abaixo, pausa):
    """Ganho da trilha: 'abaixo' dB sob a fala, 'pausa' dB nas pausas, com transição de ~300 ms."""
    # mantém baixo 400 ms depois da fala (como um editor), depois suaviza
    seg = int(0.4 * TAXA)
    falando = np.convolve(ativo.astype(np.float64), np.ones(seg), mode='full')[:len(ativo)] > 0
    g = np.where(falando, abaixo, pausa)
    k = int(0.3 * TAXA)
    g = np.convolve(g, np.ones(k) / k, mode='same')
    return 10 ** (g / 20)


def main(material, saida, extra=False):
    rng = np.random.default_rng(14 if not extra else 15)
    os.makedirs(os.path.join(saida, 'casos'), exist_ok=True)
    os.makedirs(os.path.join(saida, 'vozes'), exist_ok=True)
    passaro = ler(os.path.join(material, PASSARO))
    casos = []
    cozinha = ler(os.path.join(material, COZINHA)) if extra else None
    for nome, arq_voz, arq_mus in (VOZES_EXTRA if extra else VOZES):
        if extra:
            pausa = np.zeros((2, int(0.4 * TAXA)))
            v = np.hstack([np.hstack([ler(os.path.join(material, a)), pausa]) for a in arq_voz])
        else:
            v = ler(os.path.join(material, arq_voz))
        v = np.vstack([v.mean(axis=0)] * 2)  # voz no centro (como num vídeo)
        p, ativo = potencia_ativa(v)
        v *= np.sqrt(10 ** (NIVEL_VOZ / 10) / p)
        p, ativo = potencia_ativa(v)
        n = v.shape[1]
        ativo = np.concatenate([ativo, np.zeros(n - len(ativo), bool)])
        mus = ler(os.path.join(material, arq_mus))
        mus = recortar(mus, n, 5 * TAXA if mus.shape[1] > n + 5 * TAXA else 0)
        ruido = rosa(n, rng)
        itens = [('limpa', 'limpa', None, v.copy(), None)]
        for s in SNRS:
            itens.append((f'musica{s:+d}', 'musica', s, v + no_nivel(mus, p, s), None))
        for s in SNRS:
            itens.append((f'ruido{s:+d}', 'ruido', s, v + no_nivel(ruido, p, s), None))
        if extra:
            coz = recortar(cozinha, n, 10 * TAXA)
            for s in SNRS:
                itens.append((f'cozinha{s:+d}', 'cozinha', s, v + no_nivel(coz, p, s), None))
        for nome_sala, rt60, drr, pos in SALAS:
            itens.append((f'eco-{nome_sala}', 'eco', pos, convoluir(v, sala(rt60, drr, rng)), {'rt60': rt60, 'drr': drr}))
        # Documentário: trilha 20 dB abaixo sob a fala e 8 dB abaixo nas pausas + floresta 25 dB abaixo
        trilha = no_nivel(mus, p, 0) * envelope(ativo, -20.0, -8.0)
        vento = no_nivel(resample_poly(rosa(n // 8 + 8, rng), 8, 1, axis=1)[:, :n], p, 31)  # rosa mais escuro
        aves = np.zeros((2, n))
        for ini in rng.integers(0, max(1, n - passaro.shape[1]), size=max(2, n // (3 * TAXA))):
            k = min(passaro.shape[1], n - ini)
            aves[:, ini:ini + k] += passaro[:, :k]
        aves = no_nivel(aves, p, 28)
        itens.append(('documentario', 'documentario', None, v + trilha + vento + aves, None))
        itens.append(('eco-medio+ruido+10', 'eco+ruido', None,
                      convoluir(v, sala(0.7, 2.0, rng)) + no_nivel(ruido, p, 10), None))
        escrever(os.path.join(saida, 'vozes', nome + '.wav'), v)
        for ident, tipo, nivel, x, info in itens:
            pico = np.abs(x).max()
            if pico > 0.98:
                x = x * 0.98 / pico
            arq = f'{nome}_{ident}.wav'
            escrever(os.path.join(saida, 'casos', arq), x)
            c = {'arquivo': arq, 'voz': nome, 'caso': ident, 'tipo': tipo, 'nivel': nivel,
                 'segundos': round(n / TAXA, 2), 'ref': nome + '.wav'}
            if info:
                c.update(info)
            casos.append(c)
        print(nome, f'{n / TAXA:.1f} s', len(itens), 'casos')
    with open(os.path.join(saida, 'casos.json'), 'w', encoding='utf-8') as f:
        json.dump(casos, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], len(sys.argv) > 3 and sys.argv[3] == 'extra')
