"""Bancada do áudio (P14): confere os critérios de notas-dev/bancada-audio.md e monta as tabelas.

    python3 -I avaliar.py SAIDA [TRATADO]

SAIDA: pasta do gerar.py, com nota_original.csv e dnsmos_original.csv (e, se houver tratamento,
TRATADO/mix/*.wav, TRATADO/limpa/*.wav, TRATADO/dnsmos_tratado.csv e TRATADO/nota_tratado.csv).
Grava SAIDA/resultado.md (tabelas e veredito) e SAIDA/resultado.json.
"""
import csv
import json
import os
import sys

import numpy as np
import soundfile as sf
from scipy.stats import spearmanr

LIMPA = 99  # posição da voz limpa no gabarito das séries de nível (acima de qualquer SNR)


def ler_csv(caminho):
    if not os.path.exists(caminho):
        return {}
    with open(caminho, encoding='utf-8') as f:
        return {r['arquivo']: r for r in csv.DictReader(f)}


def mono(caminho):
    x, _ = sf.read(caminho, always_2d=True, dtype='float64')
    return x.mean(axis=1)


def si_sdr(ref, est):
    n = min(len(ref), len(est))
    ref = ref[:n] - ref[:n].mean()
    est = est[:n] - est[:n].mean()
    a = np.dot(est, ref) / (np.dot(ref, ref) + 1e-20)
    alvo = a * ref
    return 10 * np.log10(np.sum(alvo ** 2) / (np.sum((est - alvo) ** 2) + 1e-20) + 1e-20)


def onda(ref, est):
    """P15: quanto o que não é a voz (fundo e chiado que sobram) sobe e desce no tempo: desvio do nível, em dB,
    em quadros de 100 ms. Chiado constante no original dá ~2 dB; o "volume em onda" do P14 dava 5 a 7."""
    n = min(len(ref), len(est))
    ref, est = ref[:n], est[:n]
    resto = est - np.dot(est, ref) / (np.dot(ref, ref) + 1e-20) * ref
    q = int(0.1 * 44100)
    k = n // q
    return float(np.std(10 * np.log10((resto[:k * q].reshape(k, q) ** 2).mean(axis=1) + 1e-12)))


def rho(a, b):
    if len(set(a)) < 2 or len(set(b)) < 2:
        return float('nan')
    return float(spearmanr(a, b).statistic)


def f(v, casas=1):
    return '—' if v is None or (isinstance(v, float) and np.isnan(v)) else f'{v:.{casas}f}'


def main(saida, tratado=None):
    casos = json.load(open(os.path.join(saida, 'casos.json'), encoding='utf-8'))
    nota = ler_csv(os.path.join(saida, 'nota_original.csv'))
    dn = ler_csv(os.path.join(saida, 'dnsmos_original.csv'))
    dn_t = ler_csv(os.path.join(tratado, 'dnsmos_tratado.csv')) if tratado else {}
    nota_t = ler_csv(os.path.join(tratado, 'nota_tratado.csv')) if tratado else {}
    for c in casos:
        a = c['arquivo']
        r = nota.get(a, {})
        c['nota'] = float(r['nota']) if r.get('nota') and r.get('semFala') != 'true' else None
        c['semFala'] = r.get('semFala') == 'true'
        c['dbFundo'] = float(r['dbFundo']) if r.get('dbFundo') else None
        d = dn.get(a)
        c['sig'], c['bak'], c['ovrl'] = (float(d['SIG']), float(d['BAK']), float(d['OVRL'])) if d else (None,) * 3
        ref = mono(os.path.join(saida, 'vozes', c['ref']))
        orig = mono(os.path.join(saida, 'casos', a))
        c['sisdr'] = si_sdr(ref, orig)
        if tratado and os.path.exists(os.path.join(tratado, 'mix', a)):
            mix = mono(os.path.join(tratado, 'mix', a))
            c['sisdr_t'] = si_sdr(ref, mix)
            if c['tipo'] in ('ruido', 'cozinha', 'eco+ruido'):
                c['onda'] = onda(ref, orig)
                c['onda_t'] = onda(ref, mix)
            c['sisdr_limpa'] = si_sdr(ref, mono(os.path.join(tratado, 'limpa', a)))
            d = dn_t.get(a)
            c['sig_t'], c['bak_t'], c['ovrl_t'] = (float(d['SIG']), float(d['BAK']), float(d['OVRL'])) if d else (None,) * 3
            r = nota_t.get(a, {})
            c['nota_t'] = float(r['nota']) if r.get('nota') and r.get('semFala') != 'true' else None
        # posição no gabarito dentro da série (maior = melhor)
        c['gab'] = LIMPA if c['tipo'] == 'limpa' else c['nivel']

    vozes = sorted({c['voz'] for c in casos})
    linhas, veredito = [], {}

    # ---- Nota do app
    def serie(v, tipo):
        s = [c for c in casos if c['voz'] == v and c['tipo'] in ('limpa', tipo)]
        return s, [c['gab'] for c in s]

    def criterio_ordem(chave):
        res = {}
        for v in vozes:
            for tipo in ('musica', 'ruido', 'cozinha', 'eco'):
                s, g = serie(v, tipo)
                if len(s) < 2:
                    continue
                x = [c[chave] if c.get(chave) is not None else -1 for c in s]
                res[f'{v} {tipo}'] = rho(x, g)
        return res

    ordem_nota = criterio_ordem('nota')
    ordem_dns = criterio_ordem('ovrl')
    c1 = all(r >= 0.9 for r in ordem_nota.values())
    alto = [c for c in casos if (c['tipo'] == 'musica' and c['nivel'] >= 15) or c['tipo'] == 'documentario']
    c2 = all(c['nota'] is not None and c['nota'] >= 8 for c in alto)
    igual = [c for c in casos if c['tipo'] == 'musica' and c['nivel'] <= 0]
    c3 = all(c['nota'] is not None and c['nota'] <= 5 for c in igual)
    eco_ruim = [c for c in casos if c['caso'] in ('eco-forte', 'eco-distante')]
    c4 = all(c['nota'] is not None and c['nota'] <= 4 for c in eco_ruim)
    conc = {}
    for v in vozes:
        s = [c for c in casos if c['voz'] == v and c['tipo'] in ('limpa', 'ruido', 'cozinha', 'eco', 'eco+ruido')]
        conc[v] = rho([c['nota'] if c['nota'] is not None else -1 for c in s], [c['ovrl'] for c in s])
    c5 = all(r >= 0.8 for r in conc.values())
    veredito['nota'] = {'ordem': c1, 'alto>=8': c2, 'igual<=5': c3, 'eco<=4': c4, 'dnsmos>=0.8': c5,
                        'aprovada': c1 and c2 and c3 and c4 and c5}
    dns_ok = all(r >= 0.9 for k, r in ordem_dns.items() if not k.endswith('musica'))
    veredito['dnsmos'] = {'ordem_ruido_eco': dns_ok}

    sim = lambda b: 'passa' if b else '**não passa**'
    linhas.append('## Nota do app\n')
    linhas.append('| Critério | Resultado | Detalhe |')
    linhas.append('|---|---|---|')
    linhas.append(f'| 1. Ordem certa em cada série (Spearman ≥ 0,9) | {sim(c1)} | '
                  + '; '.join(f'{k} {f(r, 2)}' for k, r in ordem_nota.items()) + ' |')
    linhas.append(f'| 2. Música a +15 dB ou mais e documentário → ≥ 8 | {sim(c2)} | '
                  + ', '.join(f"{c['voz']} {c['caso']} {f(c['nota'])}" for c in alto if c['nota'] is None or c['nota'] < 8) + ' |')
    linhas.append(f'| 3. Música a 0 dB ou abaixo → ≤ 5 | {sim(c3)} | '
                  + ', '.join(f"{c['voz']} {c['caso']} {f(c['nota'])}" for c in igual if c['nota'] is None or c['nota'] > 5) + ' |')
    linhas.append(f'| 4. Eco forte e voz distante → ≤ 4 | {sim(c4)} | '
                  + ', '.join(f"{c['voz']} {c['caso']} {f(c['nota'])}" for c in eco_ruim if c['nota'] is None or c['nota'] > 4) + ' |')
    linhas.append(f'| 5. Mesma ordem do DNSMOS em ruído e eco (≥ 0,8) | {sim(c5)} | '
                  + '; '.join(f'{k} {f(r, 2)}' for k, r in conc.items()) + ' |')
    linhas.append(f"\n**Nota do app: {'APROVADA' if veredito['nota']['aprovada'] else 'REPROVADA'}.**\n")
    linhas.append('## DNSMOS P.835 (OVRL) como substituto\n')
    linhas.append(f'Ordem em ruído e eco (Spearman ≥ 0,9 em cada série): {sim(dns_ok)}. '
                  + '; '.join(f'{k} {f(r, 2)}' for k, r in ordem_dns.items()) + '\n')

    # ---- Tratamento
    if tratado:
        alvo = [c for c in casos if c['tipo'] in ('musica', 'ruido', 'cozinha') and c['nivel'] <= 10 and 'sisdr_t' in c]
        ganho = [c['sisdr_t'] - c['sisdr'] for c in alvo]
        t1 = len(ganho) > 0 and float(np.mean(ganho)) >= 3
        com = [c for c in casos if c.get('ovrl_t') is not None]
        dif = [c['ovrl_t'] - c['ovrl'] for c in com]
        frac = float(np.mean([d >= 0 for d in dif])) if dif else 0
        t2 = len(dif) > 0 and frac >= 0.9 and min(dif) >= -0.2
        veredito['tratamento'] = {'sisdr_medio': float(np.mean(ganho)) if ganho else None, 'sisdr>=3': t1,
                                  'ovrl_nao_piora': frac, 'ovrl_pior_queda': min(dif) if dif else None,
                                  'ovrl_ok': t2, 'aprovado_nos_numeros': t1 and t2}
        linhas.append('## Tratamento do app (margem 12, limpeza 100)\n')
        linhas.append('| Critério | Resultado | Detalhe |')
        linhas.append('|---|---|---|')
        linhas.append(f'| 1. SI-SDR melhora ≥ 3 dB em média (música e ruído de +10 a −5 dB) | {sim(t1)} | '
                      f'média {f(float(np.mean(ganho)) if ganho else None)} dB em {len(ganho)} casos |')
        piores = sorted(zip(dif, com), key=lambda p: p[0])[:5]
        linhas.append(f'| 2. DNSMOS OVRL não piora em ≥ 90% e nunca cai > 0,2 | {sim(t2)} | '
                      f'não piora em {100 * frac:.0f}%; maiores quedas: '
                      + ', '.join(f"{c['voz']} {c['caso']} {d:+.2f}" for d, c in piores if d < 0) + ' |')
        # P15: o app só oferece o tratamento com nota ≤ 5 (arredondada, como na janela)
        of = [c for c in com if c.get('nota') is not None and round(c['nota']) <= 5]
        dif_of = [c['ovrl_t'] - c['ovrl'] for c in of]
        if dif_of:
            frac_of = float(np.mean([d >= 0 for d in dif_of]))
            veredito['tratamento']['oferecido'] = {'casos': len(of), 'ovrl_nao_piora': frac_of, 'ovrl_pior_queda': min(dif_of),
                                                   'ok': frac_of >= 0.9 and min(dif_of) >= -0.2}
            linhas.append(f'| 2b. (P15) O mesmo só onde o app oferece o tratamento (nota ≤ 5) | '
                          f'{sim(frac_of >= 0.9 and min(dif_of) >= -0.2)} | {len(of)} casos; não piora em {100 * frac_of:.0f}%; '
                          f'pior {min(dif_of):+.2f} |')
        linhas.append('| 3. O Heric ouve e acha que melhora | (esperando) | amostras antes/depois |')
        # P15: volume em onda (medida acrescentada depois do P14; não é critério fixado antes, só informa)
        ond = [c for c in casos if c.get('onda_t') is not None and (c['nivel'] is None or c['nivel'] <= 10)]
        if ond:
            dif_o = [c['onda_t'] - c['onda'] for c in ond]
            pior_o = max(zip(dif_o, ond), key=lambda p: p[0])
            veredito['tratamento']['onda_media'] = float(np.mean(dif_o))
            linhas.append(f'| (P15, só informa) Volume em onda: desvio do que não é voz, depois − antes, ruído até +10 dB | '
                          f'média {float(np.mean(dif_o)):+.1f} dB | pior {pior_o[1]["voz"]} {pior_o[1]["caso"]} {pior_o[0]:+.1f} dB |')
        linhas.append(f"\n**Tratamento nos números: {'APROVADO' if t1 and t2 else 'REPROVADO'}.**\n")

    # ---- Tabela por caso
    linhas.append('## Tabela por caso\n')
    cab = '| Voz | Caso | Nota do app | dB fundo | DNSMOS SIG / BAK / OVRL | SI-SDR antes'
    if tratado:
        cab += ' | SI-SDR depois | Só a voz limpa | OVRL depois | Nota depois'
    linhas.append(cab + ' |')
    linhas.append('|' + '---|' * cab.count('|'))
    ordem_tipo = {'limpa': 0, 'musica': 1, 'ruido': 2, 'cozinha': 3, 'eco': 4, 'documentario': 5, 'eco+ruido': 6}
    for c in sorted(casos, key=lambda c: (c['voz'], ordem_tipo[c['tipo']], -(c['nivel'] if c['nivel'] is not None else 0))):
        nt = 'sem fala' if c['semFala'] else f(c['nota'])
        l = (f"| {c['voz']} | {c['caso']} | {nt} | {f(c['dbFundo'])} | "
             f"{f(c['sig'], 2)} / {f(c['bak'], 2)} / {f(c['ovrl'], 2)} | {f(c['sisdr'])}")
        if tratado:
            l += (f" | {f(c.get('sisdr_t'))} | {f(c.get('sisdr_limpa'))} | {f(c.get('ovrl_t'), 2)} | {f(c.get('nota_t'))}")
        linhas.append(l + ' |')

    with open(os.path.join(saida, 'resultado.md'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(linhas) + '\n')
    with open(os.path.join(saida, 'resultado.json'), 'w', encoding='utf-8') as fh:
        json.dump({'veredito': veredito, 'casos': casos}, fh, ensure_ascii=False, indent=1, default=float)
    print('\n'.join(linhas[:40]))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
