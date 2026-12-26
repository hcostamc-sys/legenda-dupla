"""Testes da interface (PLANO.md 12.2) com Playwright para Python e o player falso (?mock=1).

Uso (na raiz do projeto):
    pip install --break-system-packages playwright
    python3 -m playwright install chromium      # se não instalar, usa /usr/bin/google-chrome
    python3 tests/e2e_test.py

Sobe um servidor local próprio, roda tudo e salva as capturas em tests/capturas/.
"""
import functools
import http.server
import json
import os
import re
import shutil
import socketserver
import sys
import tempfile
import threading
import time
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright, expect

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAPTURAS = os.path.join(RAIZ, 'tests', 'capturas')
ID = 'arj7oStGLkU'


# ---------------------------------------------------------------- arquivos de teste

def ts(seg):
    ms = round(seg * 1000)
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'


def criar_legendas(pasta):
    """Legenda feita por pessoa: 40 falas de 2 s com 0,2 s de intervalo, começando em 0,5 s."""
    en, pt = [], []
    for i in range(40):
        s = 0.5 + i * 2.2
        e = s + 2.0
        en.append(f'{i + 1}\n{ts(s)} --> {ts(e)}\nLine {i + 1} of the test, with words.\n')
        pt.append(f'{i + 1}\n{ts(s)} --> {ts(e)}\nLinha {i + 1} do teste, com ação.\n')
    caminho_en = os.path.join(pasta, '[English] Vídeo de teste [DownSub.com].srt')
    caminho_pt = os.path.join(pasta, '[Portuguese] Vídeo de teste [DownSub.com].srt')
    with open(caminho_en, 'w', encoding='utf-8') as f:
        f.write('\n'.join(en))
    with open(caminho_pt, 'w', encoding='utf-8') as f:
        f.write('\n'.join(pt))
    return caminho_en, caminho_pt


# ---------------------------------------------------------------- servidor

class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        # Como o GitHub Pages: o .wasm vai comprimido (gzip) e o Content-Length é o tamanho comprimido,
        # menor que o arquivo que o navegador entrega já descomprimido.
        if self.path.split('?')[0].endswith('.wasm') and 'gzip' in self.headers.get('Accept-Encoding', ''):
            import gzip
            caminho = self.translate_path(self.path.split('?')[0])
            try:
                with open(caminho, 'rb') as f:
                    corpo = gzip.compress(f.read(), 6)
            except OSError:
                return super().do_GET()
            self.send_response(200)
            self.send_header('Content-Type', 'application/wasm')
            self.send_header('Content-Encoding', 'gzip')
            self.send_header('Content-Length', str(len(corpo)))
            self.end_headers()
            self.wfile.write(corpo)
            return
        # Como o app Android entrega o áudio tratado (ServicoVoz.responder): pedido com Range → 206. Sem isso
        # o Chrome não consegue pular para outro ponto do áudio.
        rng = self.headers.get('Range')
        if rng and self.path.split('?')[0].endswith('.wav'):
            import re as _re
            caminho = self.translate_path(self.path.split('?')[0])
            try:
                with open(caminho, 'rb') as f:
                    dados = f.read()
            except OSError:
                return super().do_GET()
            m = _re.match(r'bytes=(\d*)-(\d*)', rng.strip())
            tam = len(dados)
            ini, fim = 0, tam - 1
            if m and m.group(1):
                ini = int(m.group(1))
                if m.group(2):
                    fim = min(tam - 1, int(m.group(2)))
            elif m and m.group(2):
                ini = max(0, tam - int(m.group(2)))
            if ini >= tam:
                self.send_response(416)
                self.send_header('Content-Range', f'bytes */{tam}')
                self.end_headers()
                return
            self.send_response(206)
            self.send_header('Content-Type', 'audio/wav')
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Range', f'bytes {ini}-{fim}/{tam}')
            self.send_header('Content-Length', str(fim - ini + 1))
            self.end_headers()
            try:
                self.wfile.write(dados[ini:fim + 1])
            except (BrokenPipeError, ConnectionResetError):
                pass
            return
        return super().do_GET()


def subir_servidor():
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.TCPServer.request_queue_size = 128  # com 5 (padrão), a máquina ocupada recusava arquivos da página
    handler = functools.partial(Silencioso, directory=RAIZ)
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


# ---------------------------------------------------------------- ajudantes

def esperar(cond, limite=8.0, passo=0.05, msg='condição'):
    fim = time.time() + limite
    while time.time() < fim:
        v = cond()
        if v:
            return v
        time.sleep(passo)
    raise AssertionError(f'Tempo esgotado esperando: {msg}')


def exibida(page):
    return page.evaluate('window.__ld.S.exibida')


def estado(page):
    return page.evaluate('window.__ld.estado()')


def tempo(page):
    return page.evaluate('window.__ld.tempo()')


def arrastar(page, seletor, dx):
    caixa = page.locator(seletor).bounding_box()
    x = caixa['x'] + caixa['width'] / 2
    y = caixa['y'] + caixa['height'] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    for k in range(1, 7):
        page.mouse.move(x + dx * k / 6, y + 2 * k / 6)
        time.sleep(0.02)
    page.mouse.up()


def tocar_rapido(page, seletor):
    caixa = page.locator(seletor).bounding_box()
    x = caixa['x'] + caixa['width'] / 2
    y = caixa['y'] + caixa['height'] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    time.sleep(0.05)
    page.mouse.up()


def tocar_fora(page):
    """Toque rápido no vídeo, fora dos botões (no alto, à esquerda do meio)."""
    c = page.locator('#area-video').bounding_box()
    page.mouse.move(c['x'] + c['width'] * 0.25, c['y'] + c['height'] * 0.3)
    page.mouse.down()
    time.sleep(0.05)
    page.mouse.up()


def controles(page):
    """O que está à mostra por cima do vídeo: 'nada', 'pausa' ou 'play' (os dois com o botão de tela cheia)."""
    return page.evaluate("""() => { const v = (q) => { const e = getComputedStyle(document.querySelector(q)); return e.opacity > 0.98 && e.pointerEvents === 'auto'; };
        const some = (q) => { const e = getComputedStyle(document.querySelector(q)); return e.opacity < 0.02 && e.pointerEvents === 'none'; };
        const icone = getComputedStyle(document.querySelector('#btn-play-video .ico-play')).display === 'none' ? 'pausa' : 'play';
        if (v('#btn-play-video') && v('#btn-tela-cheia')) return icone;
        return some('#btn-play-video') && some('#btn-tela-cheia') ? 'nada' : 'no meio da troca'; }""")


resultados = []


def vel_lista(page):
    """Rótulos da barra de velocidade (versão 22), na ordem dos passos."""
    return page.evaluate("""() => document.querySelector('#linha-velocidade input.barra-vel').dataset.vels
        .split(',').map(Number).map((v) => (v < 1 - 1e-6 ? v.toFixed(2).replace('.', ',') : String(v).replace('.', ',')) + '×')""")


def vel_escolher(page, rotulo):
    """Arrasta a barra até o passo do rótulo e solta (input + change)."""
    k = vel_lista(page).index(rotulo)
    page.evaluate("""(k) => { const b = document.querySelector('#linha-velocidade input.barra-vel');
        b.value = String(k); b.dispatchEvent(new Event('input', { bubbles: true }));
        b.dispatchEvent(new Event('change', { bubbles: true })); }""", k)


def caso(nome):
    def deco(fn):
        def rodar(*a, **k):
            t0 = time.time()
            fn(*a, **k)
            resultados.append(nome)
            print(f'ok - {nome} ({time.time() - t0:.1f} s)', flush=True)
        return rodar
    return deco


# ---------------------------------------------------------------- casos

@caso('1. Carregar link e os dois arquivos de uma vez; abrir o vídeo')
def t_abrir(page, url, en, pt):
    page.goto(url)
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    expect(page.locator('#btn-abrir')).to_be_disabled()
    page.fill('#campo-link', 'texto qualquer')
    expect(page.locator('#msg-link')).to_have_text('Não reconheci esse link do YouTube.')
    page.fill('#campo-link', f'Assista no YouTube: https://youtu.be/{ID}?si=abc')
    assert page.locator('#btn-trocar-papeis').count() == 0  # não existe mais botão Trocar
    page.set_input_files('#arq-estudo', [pt, en])  # português primeiro: o app deve trocar sozinho
    expect(page.locator('#info-estudo')).to_contain_text('[English]')
    expect(page.locator('#info-estudo')).to_contain_text('inglês · 40 falas lidas')
    expect(page.locator('#info-traducao')).to_contain_text('[Portuguese]')
    expect(page.locator('#info-traducao')).to_contain_text('português')
    # um arquivo por vez, nos botões "errados": o app reconhece o idioma e arruma sozinho
    page.set_input_files('#arq-estudo', [pt])
    page.set_input_files('#arq-traducao', [en])
    expect(page.locator('#info-estudo')).to_contain_text('[English]')
    expect(page.locator('#info-traducao')).to_contain_text('[Portuguese]')
    expect(page.locator('#btn-abrir')).to_be_enabled()
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    assert page.evaluate('location.hash') == '#assistir'
    expect(page.locator('#titulo-video')).to_have_text('Vídeo de teste')
    expect(page.locator('#btn-tocar-grande')).to_be_visible()
    # antes do primeiro play a camada de gestos não captura toques
    assert page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'none'


@caso('2. Tocar; a fala 1 aparece com as duas linhas')
def t_tocar(page):
    page.click('#btn-tocar-grande')
    esperar(lambda: estado(page) == 1, msg='tocando')
    esperar(lambda: page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'auto',
            msg='camada de gestos ativa')
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    expect(page.locator('#caixa-l1')).to_have_text('Line 1 of the test, with words.', timeout=4000)
    expect(page.locator('#caixa-l2')).to_have_text('Linha 1 do teste, com ação.')
    # só o botão de play/pausa e a barra do tempo; nada de lista lateral nem chips
    for sel in ['#painel-lista', '#btn-anterior', '#btn-proxima', '#btn-mais5', '#btn-pausa-auto', '#btn-velocidade']:
        assert page.locator(sel).count() == 0, sel
    expect(page.locator('#btn-play')).to_have_attribute('aria-label', 'Pausar')


@caso('3. Arrastar sobre o vídeo e sobre a caixa de legenda (esquerda avança, direita volta)')
def t_arrastar(page):
    i0 = exibida(page)
    arrastar(page, '#camada-gestos', -150)  # esquerda = avançar (como virar página)
    esperar(lambda: exibida(page) == i0 + 1, msg='avançou pelo vídeo')
    arrastar(page, '#camada-gestos', -150)
    esperar(lambda: exibida(page) == i0 + 2, msg='avançou de novo')
    arrastar(page, '#camada-gestos', 150)  # direita = voltar
    esperar(lambda: exibida(page) == i0 + 1, msg='voltou pelo vídeo')
    arrastar(page, '#caixa-legenda', -150)
    esperar(lambda: exibida(page) == i0 + 2, msg='avançou pela caixa')
    arrastar(page, '#caixa-legenda', 150)
    esperar(lambda: exibida(page) == i0 + 1, msg='voltou pela caixa')
    # três arrastos rápidos para a direita voltam exatamente três falas
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    esperar(lambda: exibida(page) == i0 + 4, msg='três à frente')
    time.sleep(0.9)
    for _ in range(3):
        arrastar(page, '#camada-gestos', 150)
    esperar(lambda: exibida(page) == i0 + 1, msg='três para trás')
    # inverter direção do arraste: volta ao sentido antigo (esquerda volta)
    page.evaluate("window.__ld.S.ajustes.inverterArraste = true")
    time.sleep(0.9)
    arrastar(page, '#camada-gestos', -150)
    esperar(lambda: exibida(page) == i0, msg='invertido: esquerda volta')
    page.evaluate("window.__ld.S.ajustes.inverterArraste = false")


@caso('4. Toque mostra os botões do vídeo, que pausam e tocam; segurar o dedo no vídeo anda em 2× até soltar')
def t_toque(page):
    esperar(lambda: estado(page) == 1, msg='tocando antes do toque')
    tocar_rapido(page, '#camada-gestos')
    esperar(lambda: controles(page) == 'pausa', msg='o toque mostrou os botões')
    assert estado(page) == 1, 'o toque no vídeo pausou'
    page.click('#btn-play-video')
    esperar(lambda: estado(page) == 2, msg='pausou pelo botão do meio')
    esperar(lambda: controles(page) == 'play', msg='a pausa virou play')
    # P12: botão de tela cheia no canto inferior direito do vídeo
    v, b = page.locator('#area-video').bounding_box(), page.locator('#btn-tela-cheia').bounding_box()
    assert b['x'] + b['width'] > v['x'] + v['width'] - 20 and b['x'] > v['x'] + v['width'] / 2, (b, v)
    assert b['y'] + b['height'] > v['y'] + v['height'] - 20, (b, v)
    page.screenshot(path=os.path.join(CAPTURAS, 'p12-tela-cheia-direita.png'))
    page.click('#btn-play-video')
    esperar(lambda: estado(page) == 1, msg='voltou a tocar pelo botão do meio')
    esperar(lambda: controles(page) == 'nada', msg='os botões sumiram')
    vel = lambda: page.evaluate('window.__ld.S.player.velocidade()')
    vel0 = vel()
    salva = page.evaluate('window.__ld.S.ajustes.velocidade')
    caixa = page.locator('#camada-gestos').bounding_box()
    page.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] / 2)
    # tocando: segurar → 2× com o selo no topo do vídeo; soltar → volta à velocidade de antes
    page.mouse.down()
    expect(page.locator('#selo-rapido')).to_be_visible(timeout=2000)
    expect(page.locator('#selo-rapido')).to_contain_text('2×')
    esperar(lambda: vel() == 2, msg='2× segurando')
    assert estado(page) == 1
    page.mouse.up()
    expect(page.locator('#selo-rapido')).to_be_hidden(timeout=2000)
    esperar(lambda: vel() == vel0, msg='voltou à velocidade de antes')
    assert estado(page) == 1
    assert page.evaluate('window.__ld.S.ajustes.velocidade') == salva  # o 2× não é salvo
    assert page.locator('#retorno-gesto').inner_text().strip() != '↻ Repetindo'  # segurar não repete mais
    # pausado: anda em 2× enquanto segura e pausa de novo ao soltar
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausou')
    page.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] / 2)
    page.mouse.down()
    esperar(lambda: estado(page) == 1 and vel() == 2, msg='pausado + segurar: toca em 2×')
    page.mouse.up()
    esperar(lambda: estado(page) == 2, msg='soltou: pausado de novo')
    esperar(lambda: vel() == vel0, msg='velocidade de volta')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando de novo')
    # repetir a fala continua na tecla R
    page.locator('#titulo-video').click()
    page.keyboard.press('r')
    expect(page.locator('#retorno-gesto')).to_have_text('↻ Repetindo')


@caso('5. Teclas Espaço, ←, →, R, [ e ]; botão play/pausa; velocidade no menu')
def t_teclas(page):
    page.locator('#titulo-video').click()  # tira o foco de campos
    page.keyboard.press('Space')
    esperar(lambda: estado(page) == 2, msg='Espaço pausa')
    expect(page.locator('#btn-play')).to_have_attribute('aria-label', 'Tocar')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='botão toca')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='botão pausa')
    page.keyboard.press('Space')
    esperar(lambda: estado(page) == 1, msg='Espaço toca')
    i = exibida(page)
    page.keyboard.press('ArrowRight')
    esperar(lambda: exibida(page) == i + 1, msg='→ avança')
    time.sleep(0.9)
    page.keyboard.press('ArrowLeft')
    esperar(lambda: exibida(page) == i, msg='← volta')
    time.sleep(0.9)
    page.keyboard.press('r')
    expect(page.locator('#retorno-gesto')).to_have_text('↻ Repetindo')
    page.keyboard.press(']')
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1.25, msg='] acelera')
    page.keyboard.press('[')
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1, msg='[ volta')
    # velocidade pelo painel de ajustes
    page.click('#btn-ajustes')
    expect(page.locator('#valor-velocidade')).to_have_text('1×')
    vel_escolher(page, '1,5×')
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1.5, msg='barra 1,5×')
    expect(page.locator('#valor-velocidade')).to_have_text('1,5×')
    vel_escolher(page, '1×')
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1, msg='barra 1×')
    expect(page.locator('#valor-velocidade')).to_have_text('1×')
    # menu enxuto: nada de pausa automática, loop, pré-rolagem, opacidade...
    for k in ['pausaAuto', 'loopVezes', 'preRolagem', 'opacidadeFundo', 'modoFrases', 'linha1']:
        assert page.locator(f'[data-ajuste="{k}"]').count() == 0, k
    # bloco Controles (versão 15): inverter, velocidade e sincronia juntos
    controles = page.locator('.grupo', has=page.locator('h3', has_text='Controles'))
    assert controles.locator('[data-ajuste="inverterArraste"]').count() == 1
    assert controles.locator('#linha-velocidade').count() == 1
    assert controles.locator('#grupo-sincronia').count() == 1
    expect(controles).to_contain_text('Inverter sentido de deslizamento para avançar e retroceder')
    expect(page.locator('[data-mostra="fonteL1"]')).to_have_text('19 px (padrão)')
    # tamanho das letras: pergunta antes de trocar; "Alterar" muda as duas linhas e salva
    page.locator('[data-ajuste="fonteL1"]').fill('24')
    expect(page.locator('#dialogo')).to_be_visible()
    expect(page.locator('#dialogo-texto')).to_contain_text('de 19\u00a0px para 24\u00a0px')
    page.click('#dialogo-ok')
    expect(page.locator('#dialogo')).to_be_hidden()
    assert page.evaluate("getComputedStyle(document.querySelector('#caixa-l1')).fontSize") == '24px'
    assert page.evaluate("getComputedStyle(document.querySelector('#caixa-l2')).fontSize") == '20px'
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).fonteL1") == 24
    expect(page.locator('[data-mostra="fonteL1"]')).to_have_text('24 px (padrão: 19 px)')
    # "Cancelar" volta ao tamanho de antes
    page.locator('[data-ajuste="fonteL1"]').fill('30')
    expect(page.locator('#dialogo')).to_be_visible()
    page.click('#dialogo-cancelar')
    assert page.evaluate("getComputedStyle(document.querySelector('#caixa-l1')).fontSize") == '24px'
    assert page.locator('[data-ajuste="fonteL1"]').input_value() == '24'
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).fonteL1") == 24
    # Restaurar ajustes padrão: pergunta; "Cancelar" não muda nada; "Restaurar" volta tudo ao padrão
    page.locator('[data-ajuste="inverterArraste"]').check()
    page.click('#btn-restaurar-padrao')
    expect(page.locator('#dialogo')).to_be_visible()
    page.click('#dialogo-cancelar')
    assert page.evaluate('window.__ld.S.ajustes.inverterArraste') is True
    page.click('#btn-restaurar-padrao')
    page.click('#dialogo-ok')
    expect(page.locator('#dialogo')).to_be_hidden()
    esperar(lambda: page.evaluate('window.__ld.S.ajustes.fonteL1') == 19, msg='letras no padrão')
    assert page.evaluate('window.__ld.S.ajustes.inverterArraste') is False
    assert page.locator('[data-ajuste="inverterArraste"]').is_checked() is False
    assert page.evaluate("getComputedStyle(document.querySelector('#caixa-l1')).fontSize") == '19px'
    expect(page.locator('[data-mostra="fonteL1"]')).to_have_text('19 px (padrão)')
    page.click('#btn-fechar-ajustes')


@caso('5b. Folga antes da fala (v22): destino = início − folga do ajuste; pausado, avançar devagar não repete a fala; ajuste no menu')
def t_folga(page):
    page.locator('#titulo-video').click()  # tira o foco de campos
    if estado(page) != 2:
        page.keyboard.press('Space')
        esperar(lambda: estado(page) == 2, msg='pausa')
    U = page.evaluate('window.__ld.S.unidades.map((u) => [u.s, u.e])')
    i = exibida(page)
    # pausado, com mais de 0,8 s entre um toque e outro: cada → vai para a fala seguinte
    for k in (1, 2, 3):
        page.keyboard.press('ArrowRight')
        esperar(lambda: exibida(page) == i + k, msg=f'→ nº {k} avança uma fala')
        s, _ = U[i + k]
        # versão 22: destino = início da fala − folga do ajuste (0,3 s, padrão desde o P01), qualquer que seja o silêncio
        esperar(lambda: abs(tempo(page) - (s - 0.3)) < 0.02, msg=f'destino {s - 0.3:.2f} s')
        assert estado(page) == 2, 'continua pausado'
        time.sleep(0.9)
    page.keyboard.press('ArrowLeft')
    esperar(lambda: exibida(page) == i + 2, msg='← volta uma fala')
    # ajuste (P01): opções 0,18 / 0,3 / 0,45, padrão 0,3; escolher 0,45 s salva
    page.click('#btn-ajustes')
    controles = page.locator('.grupo', has=page.locator('h3', has_text='Controles'))
    assert controles.locator('#linha-folga').count() == 1
    expect(page.locator('#linha-folga .chip')).to_have_text(['0,18 s', '0,3 s', '0,45 s'])
    expect(page.locator('#linha-folga .chip.confirmada')).to_have_text('0,3 s')
    page.locator('#linha-folga .chip', has_text='0,45 s').click()
    expect(page.locator('#linha-folga .chip.confirmada')).to_have_text('0,45 s')
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).folgaFala") == 0.45
    # o ajuste muda o destino de verdade (era o defeito da v21)
    page.click('#btn-fechar-ajustes')
    page.locator('#titulo-video').click()
    j = exibida(page)
    page.keyboard.press('ArrowRight')
    esperar(lambda: exibida(page) == j + 1, msg='→ com 0,45 s')
    s8 = U[j + 1][0]
    esperar(lambda: abs(tempo(page) - (s8 - 0.45)) < 0.02, msg=f'destino {s8 - 0.45:.2f} s com folga 0,45 s')
    page.click('#btn-ajustes')
    page.locator('#linha-folga .chip', has_text='0,3 s').click()
    expect(page.locator('#linha-folga .chip.confirmada')).to_have_text('0,3 s')
    page.click('#btn-fechar-ajustes')


@caso('6. Cartão da palavra')
def t_extras(page):
    def significado(route):
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'sentences': [{'trans': 'linha (teste)', 'orig': 'Line'}],
                                       'dict': [{'pos': 'substantivo', 'terms': ['linha', 'fila']}], 'src': 'en'}))
    page.route('https://translate.googleapis.com/translate_a/single**', significado)
    page.locator('#titulo-video').click()
    if estado(page) == 1:
        page.keyboard.press('Space')
    esperar(lambda: estado(page) == 2, msg='pausado')
    page.locator('#caixa-l1 .palavra').nth(1).click()
    expect(page.locator('#cartao-palavra')).to_be_visible()
    expect(page.locator('#cp-palavra')).to_have_text(page.locator('#caixa-l1 .palavra').nth(1).inner_text().strip(',.'))
    # significado dentro do app (tradutor simulado) e botões copiar, copiar frase e dicionário
    expect(page.locator('#cp-significado .cp-principal')).to_have_text('linha (teste)')
    expect(page.locator('#cp-significado .cp-classe')).to_have_text('substantivo')
    assert page.locator('#cartao-palavra a, #cartao-palavra button').count() == 5  # fechar + 3 botões + Inserir chave (P11)
    expect(page.locator('#cp-significado .cp-ia-aviso')).to_contain_text('Tradutor com IA indisponível')
    expect(page.locator('#cp-significado .cp-ia-chave')).to_have_text('Inserir chave')
    expect(page.locator('#cp-copiar-palavra')).to_be_visible()
    expect(page.locator('#cp-copiar-frase')).to_be_visible()
    href = page.get_attribute('#cp-dicionario', 'href')
    assert href.startswith('https://dictionary.cambridge.org/search/direct/?datasetsearch=english-portuguese&q=') or 'wiktionary.org' in href, href
    page.screenshot(path=os.path.join(CAPTURAS, 'cartao-palavra.png'))
    page.click('#cp-fechar')
    expect(page.locator('#cartao-palavra')).to_be_hidden()
    # P07: tocar a 3ª e depois a 1ª palavra escolhe o trecho entre elas (qualquer direção) e traduz junto
    pal = page.locator('#caixa-l1 .palavra')
    pal.nth(2).click()
    pal.nth(0).click()
    esperado = ' '.join(pal.nth(i).inner_text() for i in range(3)).strip(',.!?')
    expect(page.locator('#cp-palavra')).to_have_text(esperado)
    expect(page.locator('#caixa-l1 .palavra.tocada')).to_have_count(3)
    page.click('#cp-fechar')
    expect(page.locator('#caixa-l1 .palavra.tocada')).to_have_count(0)
    # depois de fechar, um toque começa de novo com uma palavra só
    pal.nth(1).click()
    expect(page.locator('#caixa-l1 .palavra.tocada')).to_have_count(1)
    page.click('#cp-fechar')
    # P07: segurar a legenda volta ao início da fala (com a folga), sem ligar o loop e sem abrir o cartão.
    # Desde o teste da v0.27: repete na hora, logo que deixa de ser toque (350 ms), ainda com o dedo na tela.
    U = page.evaluate('window.__ld.S.unidades.map((u) => [u.s, u.e])')
    j = exibida(page)
    meio = (U[j][0] + U[j][1]) / 2
    page.evaluate(f'window.__ld.S.player.irPara({meio})')
    esperar(lambda: abs(tempo(page) - meio) < 0.05, msg='meio da fala')
    caixa = page.locator('#caixa-legenda').bounding_box()
    page.mouse.move(caixa['x'] + caixa['width'] / 2, caixa['y'] + caixa['height'] - 6)
    page.mouse.down()
    time.sleep(0.15)
    assert abs(tempo(page) - meio) < 0.05, 'antes de 350 ms ainda pode ser toque: não faz nada'
    time.sleep(0.45)
    destino = page.evaluate(f'window.__ld.S.player.tempo()')  # ainda segurando: já repetiu
    # Ainda segurando: no fim da fala ela volta ao começo (repete até soltar), sem ligar o loop
    page.evaluate('window.__ld.S.player.tocar()')
    time.sleep(0.5)
    page.evaluate(f'window.__ld.S.player.irPara({U[j][1] - 0.3})')
    esperar(lambda: tempo(page) < U[j][1] - 0.5 and tempo(page) >= U[j][0] - 0.4, msg='segurando: a fala repete no fim')
    assert page.evaluate('window.__ld.S.loop.ligado') is False
    page.mouse.up()
    # Soltou: no fim da fala segue para a próxima
    page.evaluate(f'window.__ld.S.player.irPara({U[j][1] - 0.3})')
    esperar(lambda: tempo(page) > U[j][1] + 0.05, msg='soltou: não repete mais')
    page.evaluate('window.__ld.S.player.pausar()')
    assert U[j][0] - 0.31 <= destino < U[j][0], (destino, U[j][0])
    assert page.evaluate('window.__ld.S.loop.ligado') is False
    expect(page.locator('#cartao-palavra')).to_be_hidden()
    # P11: com chave aceita, a IA lista os sentidos com exemplo; tocar de novo não faz novo pedido
    pedidos_ia = []
    def gemini(route):
        pedidos_ia.append(route.request.post_data)
        texto = json.dumps({'sentidos': [
            {'traducao': 'linha', 'classe': 'substantivo', 'exemplo': 'Wait in line.', 'exemplo_traducao': 'Espere na fila.'},
            {'traducao': 'fala', 'classe': 'substantivo', 'exemplo': 'He forgot his lines.', 'exemplo_traducao': 'Ele esqueceu as falas.'}],
            'nesta_fala': 2})
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'steps': [{'type': 'model_output', 'content': [{'type': 'text', 'text': texto}]}]}))
    page.route('https://generativelanguage.googleapis.com/**', gemini)
    page.evaluate("localStorage.setItem('ld.chaveGemini', JSON.stringify({chave: 'teste', ok: true, testadaEm: ''}))")
    for _ in range(2):
        page.locator('#caixa-l1 .palavra').nth(1).click()
        expect(page.locator('#cp-significado .cp-lista li')).to_have_count(2)
        expect(page.locator('#cp-significado li.cp-atual .cp-nesta-fala')).to_have_text('nesta fala')
        expect(page.locator('#cp-significado .cp-exemplo').first).to_have_text('Wait in line.')
        page.screenshot(path=os.path.join(CAPTURAS, 'cartao-palavra-ia.png'))
        page.click('#cp-fechar')
    assert len(pedidos_ia) == 1, pedidos_ia
    page.evaluate("localStorage.removeItem('ld.chaveGemini')")
    page.unroute('https://generativelanguage.googleapis.com/**')
    page.unroute('https://translate.googleapis.com/translate_a/single**')
    # os atalhos continuam valendo depois de mexer na barra de progresso
    page.locator('#barra-progresso').click()
    st = estado(page)
    page.keyboard.press('Space')
    esperar(lambda: estado(page) != st, msg='Espaço depois da barra')
    if estado(page) != 1:
        page.keyboard.press('Space')
    page.evaluate('window.__ld.S.player.irPara(5)')
    time.sleep(0.3)


@caso('6b. Loop da fala, trecho A–B e menu da tradução (tamanho automático)')
def t_repeticao(page):
    page.locator('#titulo-video').click()
    if estado(page) != 1:
        page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando')
    # botões: A–B, tradução e modo lista à esquerda (P12: sem o botão do loop); play na ponta direita
    # P18: o balão de comentários fica escondido no player falso (só aparece no app 31+)
    assert page.locator('.controles button:visible').count() == 4
    assert page.locator('#btn-comentarios').is_hidden()
    assert page.locator('#btn-loop').count() == 0
    xs = page.evaluate("""() => [...document.querySelectorAll('.controles button')].map(b => b.getBoundingClientRect().right)""")
    play_dir = page.evaluate("document.querySelector('#btn-play').getBoundingClientRect().right")
    assert play_dir == max(xs), (play_dir, xs)
    larg = page.evaluate('window.innerWidth')
    assert play_dir > larg - 40, (play_dir, larg)  # encostado na direita (polegar direito)
    page.evaluate('window.__ld.S.player.irPara(9.3)')  # fala 5 (8,9 a 10,9)
    esperar(lambda: exibida(page) == 4, msg='fala 5')
    page.keyboard.press('l')  # P12: o loop da fala segue pela tecla L
    esperar(lambda: page.evaluate('window.__ld.S.loop.ligado'), msg='loop ligado')
    voltas, ultimo, fim_t = 0, tempo(page), time.time() + 6
    while time.time() < fim_t and voltas < 2:
        t = tempo(page)
        if t < ultimo - 0.5:
            voltas += 1
        ultimo = t
        time.sleep(0.03)
    assert voltas == 2, voltas
    assert exibida(page) == 4, exibida(page)
    page.keyboard.press('l')
    esperar(lambda: not page.evaluate('window.__ld.S.loop.ligado'), msg='loop desligado')
    esperar(lambda: exibida(page) == 5, limite=4, msg='seguiu sem loop')
    # A–B: o botão abre a lista das falas na tela inteira, centrada na fala atual, e pausa
    esperar(lambda: exibida(page) == 5, limite=4, msg='chegou na fala 6')
    page.click('#btn-ab')
    expect(page.locator('#tela-ab')).to_be_visible()
    esperar(lambda: estado(page) == 2, msg='pausou para escolher')
    expect(page.locator('#ab-titulo')).to_have_text('Escolha o início (A)')
    assert page.locator('#ab-lista .ab-fala').count() == 40
    expect(page.locator('#ab-lista .ab-fala.agora')).to_have_attribute('data-i', '5')
    expect(page.locator('#ab-lista .ab-fala.agora .ab-l2')).to_have_text('Linha 6 do teste, com ação.')
    # a lista ocupa a tela inteira e rola
    alt = page.evaluate("document.querySelector('#tela-ab').getBoundingClientRect().height")
    assert alt >= page.evaluate('window.innerHeight') - 1, alt
    assert page.evaluate("document.querySelector('#ab-lista').scrollHeight > document.querySelector('#ab-lista').clientHeight")
    # ✕ cancela e volta a tocar
    page.click('#ab-cancelar')
    expect(page.locator('#tela-ab')).to_be_hidden()
    esperar(lambda: estado(page) == 1, msg='voltou a tocar ao cancelar')
    assert page.evaluate('[window.__ld.S.ab.a, window.__ld.S.ab.b]') == [None, None]
    # o voltar do celular também fecha a tela, sem sair do vídeo
    page.click('#btn-ab')
    expect(page.locator('#tela-ab')).to_be_visible()
    page.go_back()
    expect(page.locator('#tela-ab')).to_be_hidden()
    expect(page.locator('#tela-assistir')).to_be_visible()
    # escolhe A (fala 6), refaz, escolhe A de novo e B (fala 7): volta ao vídeo e repete
    page.click('#btn-ab')
    page.locator('#ab-lista .ab-fala[data-i="5"]').click()
    expect(page.locator('#ab-titulo')).to_have_text('Agora o fim (B)')
    expect(page.locator('#ab-lista .ab-fala[data-i="5"]')).to_have_class(re.compile(r'marca-a'))
    page.click('#ab-refazer')
    expect(page.locator('#ab-titulo')).to_have_text('Escolha o início (A)')
    page.locator('#ab-lista .ab-fala[data-i="5"]').click()
    page.locator('#ab-lista .ab-fala[data-i="6"]').click()
    expect(page.locator('#tela-ab')).to_be_hidden()
    expect(page.locator('#tela-assistir')).to_be_visible()
    expect(page.locator('#btn-ab')).to_have_attribute('aria-pressed', 'true')
    esperar(lambda: estado(page) == 1, msg='tocando o trecho')
    # trecho repetindo: estilo próprio (borda cheia âmbar) e selo com o trecho
    expect(page.locator('#caixa-legenda')).to_have_class(re.compile(r'\bloop-ab\b'))
    expect(page.locator('#dica-ab')).to_be_visible()
    expect(page.locator('#dica-ab')).to_contain_text('Repetindo A–B')
    assert page.evaluate("getComputedStyle(document.querySelector('#caixa-legenda')).borderTopStyle") == 'solid'
    assert page.evaluate('[window.__ld.S.ab.a, window.__ld.S.ab.b]') == [5, 6]
    inicio_a = page.evaluate('window.__ld.S.unidades[5].s')
    voltou, ultimo, fim_t = False, tempo(page), time.time() + 6
    while time.time() < fim_t:
        t = tempo(page)
        if t < ultimo - 0.5:
            voltou = True
            assert abs(t - inicio_a) < 0.5, (t, inicio_a)
            break
        ultimo = t
        time.sleep(0.03)
    assert voltou, 'o trecho A–B não repetiu'
    page.click('#btn-ab')
    expect(page.locator('#btn-ab')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('#caixa-legenda')).not_to_have_class(re.compile(r'loop-ab'))
    expect(page.locator('#dica-ab')).to_be_hidden()
    # menu da tradução
    l1_com = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#caixa-l1')).fontSize)")
    page.click('#btn-traducao')
    expect(page.locator('#menu-traducao')).to_be_visible()
    expect(page.locator('#menu-traducao [data-modo="sempre"]')).to_have_attribute('aria-checked', 'true')
    page.click('#menu-traducao [data-modo="desligada"]')
    expect(page.locator('#menu-traducao')).to_be_hidden()
    expect(page.locator('#caixa-l2')).to_be_hidden()
    l1_so = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#caixa-l1')).fontSize)")
    assert l1_so > l1_com, (l1_so, l1_com)  # só a original: letra maior
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="pausado"]')
    esperar(lambda: estado(page) == 1, msg='tocando')
    expect(page.locator('#caixa-l2')).to_be_hidden()
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausado')
    expect(page.locator('#caixa-l2')).to_be_visible()
    assert page.evaluate("parseFloat(getComputedStyle(document.querySelector('#caixa-l1')).fontSize)") == l1_com
    page.click('#btn-play')
    expect(page.locator('#caixa-l2')).to_be_hidden()
    page.keyboard.press('t')  # pausado -> desativada
    page.keyboard.press('t')  # desativada -> sempre
    expect(page.locator('#caixa-l2')).to_be_visible()
    assert page.evaluate('window.__ld.S.ajustes.modoTraducao') == 'sempre'


@caso('6c. Modo lista: anterior, atual e próxima; tamanhos com a tradução; toque na vizinha')
def t_lista(page):
    page.locator('#titulo-video').click()
    # padrão de quem acabou de instalar: falas em lista; a tecla V volta para uma fala por vez
    expect(page.locator('#btn-modo-legenda')).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('v')
    expect(page.locator('#btn-modo-legenda')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('#fala-ant')).to_be_hidden()
    expect(page.locator('#fala-prox')).to_be_hidden()
    page.click('#btn-modo-legenda')
    expect(page.locator('#btn-modo-legenda')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#caixa-legenda')).to_have_class(re.compile(r'\bmodo-lista\b'))
    if estado(page) == 1:
        page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausado')
    page.evaluate('window.__ld.S.player.irPara(11.2)')  # fala 6 (11,5 a 13,5) logo depois
    page.evaluate('window.__ld.S.player.irPara(12)')
    esperar(lambda: exibida(page) == 5, msg='fala 6')
    expect(page.locator('#caixa-l1')).to_have_text('Line 6 of the test, with words.')
    expect(page.locator('#fala-ant .l1')).to_have_text('Line 5 of the test, with words.')
    expect(page.locator('#fala-prox .l1')).to_have_text('Line 7 of the test, with words.')
    expect(page.locator('#fala-ant .l2')).to_have_text('Linha 5 do teste, com ação.')
    op = lambda sel: float(page.evaluate(f"getComputedStyle(document.querySelector('{sel}')).opacity"))
    assert op('#fala-ant') < 0.6 and op('#fala-prox') < 0.6 and op('#fala-atual') == 1
    tam = lambda sel: page.evaluate(f"parseFloat(getComputedStyle(document.querySelector('{sel}')).fontSize)")
    assert tam('#fala-ant .l1') < tam('#caixa-l1')
    # a fala atual fica no meio da caixa
    meio = page.evaluate('''() => {
      const c = document.querySelector('#caixa-legenda').getBoundingClientRect();
      const a = document.querySelector('#fala-atual').getBoundingClientRect();
      return [c.top + c.height / 2, a.top + a.height / 2];
    }''')
    assert abs(meio[0] - meio[1]) < 30, meio
    # tradução desativada: as três falas crescem juntas
    l1_ant, l1_at = tam('#fala-ant .l1'), tam('#caixa-l1')
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="desligada"]')
    expect(page.locator('#fala-ant .l2')).to_be_hidden()
    assert tam('#fala-ant .l1') > l1_ant and tam('#caixa-l1') > l1_at
    # só quando pausar: pausado mostra a tradução nas três e volta ao tamanho normal
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="pausado"]')
    expect(page.locator('#fala-ant .l2')).to_be_visible()
    assert tam('#caixa-l1') == l1_at and tam('#fala-ant .l1') == l1_ant
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando')
    expect(page.locator('#fala-prox .l2')).to_be_hidden()
    assert tam('#caixa-l1') > l1_at
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausado')
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="sempre"]')
    # toque na próxima fala (P38): não muda de fala
    i = exibida(page)
    tocar_rapido(page, '#fala-prox')
    time.sleep(0.6)
    assert exibida(page) == i, 'tocar na vizinha mudou de fala'
    assert estado(page) == 2, 'tocar na vizinha com o vídeo pausado fez tocar'
    # A–B no modo lista: a vizinha fora do trecho fica mais apagada
    page.evaluate('window.__ld.S.ab = { a: window.__ld.S.exibida, b: window.__ld.S.exibida + 1 }')
    expect(page.locator('#fala-ant')).to_have_class(re.compile(r'fora-ab'))
    expect(page.locator('#fala-prox')).not_to_have_class(re.compile(r'fora-ab'))
    page.evaluate('window.__ld.S.ab = { a: null, b: null }')
    # tecla V volta para uma fala por vez
    page.keyboard.press('v')
    expect(page.locator('#btn-modo-legenda')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('#fala-ant')).to_be_hidden()
    expect(page.locator('#fala-prox')).to_be_hidden()


@caso('6d. A–B: B na mesma fala do A ou antes dele mostra aviso; selo "agora" alinhado; botões embaixo da legenda')
def t_ab_invalido(page):
    page.locator('#titulo-video').click()
    # botões embaixo da caixa da legenda; a barra do tempo continua logo abaixo do vídeo
    r = lambda sel: page.evaluate(f"(() => {{ const r = document.querySelector('{sel}').getBoundingClientRect(); return [r.top, r.bottom]; }})()")
    video, tempo_b, caixa, botoes = r('#area-video'), r('#faixa'), r('#caixa-legenda'), r('#barra-botoes')
    assert video[1] <= tempo_b[0] + 1 and tempo_b[1] <= caixa[0] + 1 and caixa[1] < botoes[0], (video, tempo_b, caixa, botoes)
    assert botoes[1] <= page.evaluate('window.innerHeight') + 1, botoes
    if estado(page) == 1:
        page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausado')
    page.evaluate('window.__ld.S.player.irPara(12)')
    esperar(lambda: exibida(page) == 5, msg='fala 6')
    page.click('#btn-ab')
    expect(page.locator('#tela-ab')).to_be_visible()
    # selo "agora" centralizado embaixo do tempo
    geo = page.evaluate("""() => {
      const b = document.querySelector('#ab-lista .ab-fala.agora');
      const t = b.querySelector('.ab-tempo').getBoundingClientRect();
      const s = b.querySelector('.ab-selo').getBoundingClientRect();
      const tx = document.createRange(); tx.selectNodeContents(b.querySelector('.ab-tempo').firstChild);
      const r = tx.getBoundingClientRect();
      return { tempo: r.left + r.width / 2, selo: s.left + s.width / 2, coluna: t.left + t.width / 2, larg: s.width };
    }""")
    assert abs(geo['tempo'] - geo['selo']) < 1.5 and abs(geo['coluna'] - geo['selo']) < 1.5, geo
    page.screenshot(path=os.path.join(CAPTURAS, 'ab-selo-agora.png'))
    page.locator('#ab-lista .ab-fala[data-i="5"]').click()  # A
    expect(page.locator('#ab-titulo')).to_have_text('Agora o fim (B)')
    expect(page.locator('#ab-lista .ab-fala[data-i="3"]')).to_have_class(re.compile(r'antes-a'))
    expect(page.locator('#ab-lista .ab-fala[data-i="7"]')).not_to_have_class(re.compile(r'antes-a'))
    # B na mesma fala: aviso, continua escolhendo o B
    page.locator('#ab-lista .ab-fala[data-i="5"]').click()
    expect(page.locator('#ab-aviso')).to_be_visible()
    expect(page.locator('#ab-aviso-titulo')).to_have_text('O trecho precisa de 2 falas ou mais')
    expect(page.locator('#ab-lista .ab-fala[data-i="5"]')).to_have_class(re.compile(r'recusada'))
    assert page.evaluate('[window.__ld.S.ab.a, window.__ld.S.ab.b, window.__ld.S.marcandoAB]') == [5, None, 'b']
    expect(page.locator('#tela-ab')).to_be_visible()
    time.sleep(0.35)
    page.screenshot(path=os.path.join(CAPTURAS, 'ab-aviso-mesma-fala.png'))
    # B antes do A: outro aviso
    page.locator('#ab-lista .ab-fala[data-i="3"]').click()
    expect(page.locator('#ab-aviso-titulo')).to_have_text('O B tem que vir depois do A')
    expect(page.locator('#ab-aviso-texto')).to_contain_text('Refazer A')
    assert page.evaluate('[window.__ld.S.ab.a, window.__ld.S.ab.b]') == [5, None]
    time.sleep(0.35)
    page.screenshot(path=os.path.join(CAPTURAS, 'ab-aviso-antes-do-a.png'))
    # o aviso some sozinho
    expect(page.locator('#ab-aviso')).to_be_hidden(timeout=6000)
    # B válido: trecho de 3 falas
    page.locator('#ab-lista .ab-fala[data-i="7"]').click()
    expect(page.locator('#tela-ab')).to_be_hidden()
    assert page.evaluate('[window.__ld.S.ab.a, window.__ld.S.ab.b]') == [5, 7]
    expect(page.locator('#dica-ab')).to_contain_text('3 falas')
    page.click('#btn-ab')
    expect(page.locator('#btn-ab')).to_have_attribute('aria-pressed', 'false')
    if estado(page) == 1:
        page.click('#btn-play')


@caso('12d. App novo: vídeo ao vivo não abre (aviso com volta ao YouTube); Short vai para o YouTube do app; padrões novos')
def t_ao_vivo_shorts(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    msgs = lambda: page.evaluate('window.__msgs')
    os.makedirs(CAPTURAS, exist_ok=True)
    # padrões de quem acabou de instalar: falas em lista e tradução "mostrar sempre"
    page.goto(base + '?mock=1&app=android&apk=6')
    page.evaluate('localStorage.clear()')
    page.reload()
    page.wait_for_function('!!window.__ld')
    assert page.evaluate('[window.__ld.S.ajustes.modoLegenda, window.__ld.S.ajustes.modoTraducao]') == ['lista', 'sempre']
    # sem link para a página de teste nos ajustes
    assert page.locator('#painel-ajustes a[href*="prototipo"]').count() == 0

    # ao vivo, visto pelo player (getVideoData().isLive)
    page.goto(base + '?mock=1&app=android&apk=6&mockAoVivo=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=KKKKKKKKKKK')")
    expect(page.locator('#tela-bloqueio')).to_be_visible(timeout=6000)
    expect(page.locator('#bloqueio-titulo')).to_have_text('Vídeos ao vivo não são suportados')
    expect(page.locator('#bloqueio-selo .selo-vivo')).to_be_visible()
    expect(page.locator('#bloqueio-voltar')).to_have_text('Voltar ao YouTube')
    expect(page.locator('#tela-carregando')).to_be_hidden()
    expect(page.locator('#tela-idioma')).to_be_hidden()
    esperar(lambda: estado(page) != 1, msg='vídeo parado')
    time.sleep(0.4)
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-ao-vivo.png'))
    n = len(msgs())
    page.click('#bloqueio-voltar')
    expect(page.locator('#tela-bloqueio')).to_be_hidden()
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    esperar(lambda: {'acao': 'youtube', 'url': ''} in msgs()[n:], limite=3, msg='voltou ao YouTube')
    expect(page.locator('.item-bib')).to_have_count(0)  # não entra em "Meus vídeos"

    # ao vivo, visto pelo gancho (resposta do YouTube) com a escolha do idioma aberta
    page.goto(base + '?mock=1&app=android&apk=6')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=LLLLLLLLLLL')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.evaluate("""window.postMessage({ ldFaixas: true, versao: 3, video: 'LLLLLLLLLLL', faixas: [], fontes: ['resposta'],
      status: 'OK', temResposta: true, semCaptions: false, aoVivo: true, agendado: false }, '*')""")
    expect(page.locator('#tela-bloqueio')).to_be_visible(timeout=3000)
    expect(page.locator('#tela-idioma')).to_be_hidden()
    n = len(msgs())
    assert page.evaluate('window.ldVoltar()') == 'ok'  # o voltar do celular faz o mesmo que o botão
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    esperar(lambda: {'acao': 'youtube', 'url': ''} in msgs()[n:], limite=3, msg='voltou ao YouTube')

    # P37: Short pelo Compartilhar abre no YouTube de dentro do app: sem aviso, sem tela de legenda
    curto = '&text=' + 'https%3A%2F%2Fyoutube.com%2Fshorts%2Fabcdefghijk%3Fsi%3Dx'
    page.goto(base + '?mock=1&app=android&apk=43' + curto)
    esperar(lambda: {'acao': 'youtube', 'url': 'https://m.youtube.com/shorts/abcdefghijk'} in msgs(), limite=4, msg='abriu o Short')
    for tela in ('#tela-bloqueio', '#tela-assistir', '#tela-idioma'):
        expect(page.locator(tela)).to_be_hidden()
    # app de antes do 43: o YouTube dele ainda não mostra Shorts; a janela pede a versão nova
    page.goto(base + '?mock=1&app=android&apk=42' + curto)
    expect(page.locator('#tela-bloqueio')).to_be_visible(timeout=4000)
    expect(page.locator('#bloqueio-titulo')).to_have_text('Atualize o app para ver Shorts')
    expect(page.locator('#bloqueio-selo .selo-shorts')).to_be_visible()
    page.click('#bloqueio-voltar')
    expect(page.locator('#tela-bloqueio')).to_be_hidden()
    assert not erros, erros
    ctx.close()


@caso('15. YouTube do app: Shorts aparecem (menos a aba); tela de Shorts com som, Salvar, menu do app oficial e rolagem automática; Compartilhar nos 3 pontinhos de toda lista')
def t_youtube_shorts(browser, base):
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'app', 'src', 'main', 'assets', 'youtube.js')
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDYoutube = { postMessage: (m) => window.__msgs.push(m) };")
    ctx.add_init_script(path=script)
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + 'tests/fixtures/nao_legenda.txt')
    page.evaluate("""() => {
      document.documentElement.lang = 'pt-BR';
      document.body.innerHTML = `
        <ytm-reel-shelf-renderer id="prateleira">Shorts</ytm-reel-shelf-renderer>
        <ytm-video-with-context-renderer id="video"><a href="https://m.youtube.com/watch?v=aaaaaaaaaaa">Vídeo normal</a></ytm-video-with-context-renderer>
        <ytm-shorts-lockup-view-model id="short"><a href="https://m.youtube.com/shorts/bbbbbbbbbbb">Short</a></ytm-shorts-lockup-view-model>
        <ytm-pivot-bar-renderer>
          <ytm-pivot-bar-item-renderer id="p-inicio"><div class="pivot-bar-item-tab pivot-w2w">Início</div></ytm-pivot-bar-item-renderer>
          <ytm-pivot-bar-item-renderer id="p-shorts"><div class="pivot-bar-item-tab pivot-shorts">Shorts</div></ytm-pivot-bar-item-renderer>
          <ytm-pivot-bar-item-renderer id="p-voce"><div class="pivot-bar-item-tab pivot-library">Você</div></ytm-pivot-bar-item-renderer>
        </ytm-pivot-bar-renderer>`;
      window.__abriu = 0;
      document.addEventListener('click', (ev) => { if (ev.target.closest('a')) { ev.preventDefault(); window.__abriu++; } });
    }""")
    expect(page.locator('#p-shorts')).to_be_hidden()  # pedido do Heric: sem aba Shorts
    for q in ('#p-inicio', '#p-voce', '#video', '#prateleira', '#short'):
        expect(page.locator(q)).to_be_visible()
    # o toque no Short fica com o YouTube; o do vídeo normal vai para o app
    page.click('#short a')
    assert page.evaluate('[window.__msgs.length, window.__abriu]') == [0, 1]
    page.click('#video a')
    assert page.evaluate('window.__abriu') == 1 and page.evaluate('window.__msgs')[0].endswith('/watch?v=aaaaaaaaaaa')
    expect(page.locator('#ld-som')).to_have_count(0)

    # P40: a folha "Share" do site vira a janela do app: manda o link, fecha sem aparecer e a folha volta a servir ao menu
    page.evaluate("""() => {
      window.__msgs.length = 0;
      window.__fechou = 0;
      const folha = document.createElement('bottom-sheet-container');
      folha.hidden = true;
      document.body.appendChild(folha);
      window.__folha = (campo) => {
        folha.innerHTML = '<button class="ytWebScrimHiddenButton">Fechar</button>' + campo;
        folha.querySelector('button').onclick = () => { window.__fechou++; setTimeout(() => { folha.hidden = true; folha.innerHTML = ''; }, 30); };
        folha.hidden = false;
      };
      window.__share = (link) => window.__folha(`<input class="unified-share-url-input" readonly value="${link}">
        <a href="https://twitter.com/intent/tweet?url=x&amp;text=Um%20v%C3%ADdeo%20%26%20tal&amp;via=YouTube">X</a>`);
    }""")
    folha = page.locator('bottom-sheet-container')
    for vez in (1, 2):
        op = page.evaluate("""async () => { window.__share('https://youtu.be/aaaaaaaaaaa?si=abc'); await null; await null;
          return getComputedStyle(document.querySelector('bottom-sheet-container')).opacity; }""")
        assert op == '0', op
        expect(folha).to_be_hidden()
        assert [json.loads(m) for m in page.evaluate('window.__msgs')] == [
            {'acao': 'compartilharLink', 'link': 'https://youtu.be/aaaaaaaaaaa?si=abc', 'titulo': 'Um vídeo & tal'}] * vez
        assert page.evaluate('window.__fechou') == vez
    esperar(lambda: page.evaluate("document.querySelector('bottom-sheet-container').style.opacity") == '', msg='folha de volta')
    # o menu dos 3 pontinhos e um link que não é do YouTube ficam com o site
    for conteudo in ("window.__folha('<div>Salvar na playlist</div>')", "window.__share('https://exemplo.com/x')"):
        page.evaluate(conteudo)
        page.wait_for_timeout(100)
        expect(folha).to_be_visible()
        assert page.evaluate("getComputedStyle(document.querySelector('bottom-sheet-container')).opacity") == '1'
    assert page.evaluate('[window.__msgs.length, window.__fechou]') == [2, 2]
    page.evaluate("document.querySelector('bottom-sheet-container').remove()")

    # P41: menu dos 3 pontinhos sem Compartilhar (busca, canal) ganha um; com Compartilhar, playlist e Mix ficam como estão.
    # Como na página real: primeiro só o texto, depois os dados e os ícones (em qualquer ordem).
    page.evaluate("""() => {
      window.__msgs.length = 0;
      const cartao = (id, href, tag = 'ytm-video-with-context-renderer') => `<${tag} id="${id}" style="display:block">
        <a href="https://m.youtube.com${href}"><h3>Título de ${id}</h3></a><a href="https://m.youtube.com/@canal">Canal</a>
        <button class="mais">⋮</button></${tag}>`;
      const caixa = document.createElement('div');
      caixa.id = 'p41';
      caixa.innerHTML = cartao('v1', '/watch?v=ccccccccccc&pp=x') + cartao('s1', '/shorts/ddddddddddd', 'ytm-shorts-lockup-view-model')
        + cartao('pl', '/watch?v=ccccccccccc&list=PLx', 'ytm-compact-playlist-renderer') + cartao('mix', '/watch?v=ccccccccccc&list=RDx&start_radio=1')
        + '<bottom-sheet-container hidden></bottom-sheet-container>';
      document.body.appendChild(caixa);
      const folha = caixa.querySelector('bottom-sheet-container');
      window.__menu = (itens, dadosDepois, soNoCartao) => {
        folha.innerHTML = '<button class="ytWebScrimHiddenButton">Fechar</button><div class="lista">' + itens.map(([nome]) =>
          `<ytm-menu-navigation-item-renderer style="display:block"><button><c3-icon></c3-icon><span class="ytAttributedStringHost">${nome}</span></button></ytm-menu-navigation-item-renderer>`).join('') + '</div>';
        folha.querySelector('button').onclick = () => { folha.hidden = true; folha.innerHTML = ''; };
        folha.hidden = false;
        const els = [...folha.querySelectorAll('ytm-menu-navigation-item-renderer')];
        const svg = () => els.forEach((e) => { e.querySelector('c3-icon').innerHTML = '<svg width="24" height="24"></svg>'; });
        if (dadosDepois) svg();
        setTimeout(() => { els.forEach((e, i) => { if (!soNoCartao) e.data = { icon: { iconType: itens[i][1] } }; }); svg(); }, 50);
      };
      // soNoCartao: a folha não traz os nomes dos ícones, só os dados do cartão (menu novo do site, visto em 24/12/2026)
      window.__abrir = (id, itens, dadosDepois, soNoCartao) => {
        const b = document.querySelector('#' + id + ' .mais');
        document.getElementById(id).data = soNoCartao ? { menuOnTap: { listItems: itens.map(([nome, icone]) =>
          ({ listItemViewModel: { title: { content: nome }, leadingImage: { sources: [{ clientResource: { imageName: icone } }] } } })) } } : {};
        b.onclick = () => window.__menu(itens, dadosDepois, soNoCartao);
        b.click();
      };
    }""")
    SALVAR = [['Salvar em "Assistir mais tarde"', 'ADD_TO_WATCH_LATER'], ['Salvar na playlist', 'BOOKMARK_BORDER']]
    nomes = lambda: page.evaluate("[...document.querySelectorAll('#p41 .lista > *')].map((e) => e.innerText.trim())")
    fechar = lambda: page.evaluate("document.querySelector('#p41 .ytWebScrimHiddenButton').click()")
    for cartao, itens, esperado in (
            ('v1', SALVAR, ['Salvar em "Assistir mais tarde"', 'Salvar na playlist', 'Compartilhar']),
            ('v1', SALVAR + [['Remover do histórico', 'DELETE']],
             ['Salvar em "Assistir mais tarde"', 'Salvar na playlist', 'Compartilhar', 'Remover do histórico']),
            ('s1', [['Enviar feedback', 'FEEDBACK']], ['Compartilhar', 'Enviar feedback']),
            ('v1', SALVAR + [['Compartilhar', 'SHARE'], ['Não tenho interesse', 'NOT_INTERESTED']],
             ['Salvar em "Assistir mais tarde"', 'Salvar na playlist', 'Compartilhar', 'Não tenho interesse']),
            ('v1', SALVAR + [['Enviar para alguém', 'SHARE']],  # outro nome, mesmo ícone: não duplica
             ['Salvar em "Assistir mais tarde"', 'Salvar na playlist', 'Enviar para alguém']),
            ('pl', [['Salvar', 'PLAYLISTS']], ['Salvar']), ('mix', [['Salvar', 'PLAYLISTS']], ['Salvar'])):
        for modo in ((False, False), (True, False), (False, True), (True, True)):
            page.evaluate('([a, b, c, d]) => window.__abrir(a, b, c, d)', [cartao, itens, *modo])
            page.wait_for_timeout(120)
            assert nomes() == esperado, (cartao, modo, nomes())
            fechar()
    # o toque manda o link do vídeo do cartão e fecha o menu
    for cartao, link in (('v1', 'https://youtu.be/ccccccccccc'), ('s1', 'https://youtube.com/shorts/ddddddddddd')):
        page.evaluate('([a, b]) => window.__abrir(a, b)', [cartao, SALVAR])
        page.wait_for_timeout(120)
        page.click('.ld-compartilhar button')
        assert json.loads(page.evaluate('window.__msgs')[-1]) == {
            'acao': 'compartilharLink', 'link': link, 'titulo': f'Título de {cartao}'}
        expect(page.locator('#p41 bottom-sheet-container')).to_be_hidden()
    # a folha das playlists, que entra na mesma caixa, não ganha o item
    page.evaluate('([a, b]) => window.__abrir(a, b)', ['v1', SALVAR])
    page.evaluate("window.__menu([['Minha playlist', 'PLAYLISTS']])")
    page.wait_for_timeout(120)
    assert nomes() == ['Minha playlist'], nomes()
    page.evaluate("document.getElementById('p41').remove()")

    # P42: a folha sobe ao abrir e, ao fechar, uma cópia do que o site tirou desce no lugar dela (peças da página real)
    page.evaluate("""() => {
      const folha = document.createElement('bottom-sheet-container');
      folha.id = 'p42';
      folha.hidden = true;
      document.body.appendChild(folha);
      window.__abrir42 = (extra = '') => {
        folha.innerHTML = `<ytw-scrim class="ytWebScrimHost" style="position:fixed;inset:0;background:rgba(0,0,0,.6)"></ytw-scrim>
          <bottom-sheet-layout><div class="ytSpecBottomSheetLayoutContainer" style="position:fixed;bottom:24px;left:8px;right:8px;background:#222">
          <div class="ytSpecBottomSheetLayoutContentWrapper" style="height:100px;overflow-y:scroll"><div style="height:400px">Itens${extra}</div></div>
          </div></bottom-sheet-layout><button class="close-button"></button>`;
        folha.hidden = false;
      };
      window.__fechar42 = async () => { folha.hidden = true; folha.textContent = ''; await null; await null;
        const c = document.querySelector('.ld-copia'); if (!c) return null;
        const f = c.querySelector('.ytSpecBottomSheetLayoutContainer');
        return { topo: Math.round(f.getBoundingClientRect().top), anim: getComputedStyle(f).animationName,
          fundo: getComputedStyle(c.querySelector('.ytWebScrimHost')).animationName, toques: getComputedStyle(c).pointerEvents,
          rolagem: f.firstElementChild.scrollTop, botoes: c.querySelectorAll('button').length }; };
      window.__anim42 = () => getComputedStyle(folha.querySelector('.ytSpecBottomSheetLayoutContainer')).animationName;
    }""")
    page.evaluate('window.__abrir42()')
    assert page.evaluate('window.__anim42()') == 'ld-folha-sobe'
    page.wait_for_timeout(350)
    topo = page.evaluate("Math.round(document.querySelector('#p42 .ytSpecBottomSheetLayoutContainer').getBoundingClientRect().top)")
    page.evaluate("document.querySelector('#p42 .ytSpecBottomSheetLayoutContentWrapper').scrollTop = 60")
    page.wait_for_timeout(100)
    assert page.evaluate('window.__fechar42()') == {'topo': topo, 'anim': 'ld-folha-desce', 'fundo': 'ld-fundo-sai',
                                                    'toques': 'none', 'rolagem': 60, 'botoes': 0}
    expect(page.locator('.ld-copia')).to_have_count(0)
    # fechada logo depois de abrir: a descida não começa do alto
    page.evaluate('window.__abrir42()')
    page.evaluate('() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
    assert page.evaluate('window.__fechar42()')['topo'] > topo
    expect(page.locator('.ld-copia')).to_have_count(0)
    # folha que não apareceu (Share do P40, Salvar dos Shorts) e celular sem animações: nada desce
    page.evaluate("""window.__abrir42('<input class="unified-share-url-input" value="">')""")
    assert page.evaluate('window.__fechar42()') is None
    page.evaluate("document.documentElement.classList.add('ld-salvando')")
    page.evaluate('window.__abrir42()')
    assert page.evaluate('window.__anim42()') == 'none' and page.evaluate('window.__fechar42()') is None
    page.evaluate("document.documentElement.classList.remove('ld-salvando')")
    page.emulate_media(reduced_motion='reduce')
    page.evaluate('window.__abrir42()')
    assert page.evaluate('window.__anim42()') == 'none' and page.evaluate('window.__fechar42()') is None
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("document.getElementById('p42').remove()")

    # tela de Shorts, com as peças que a página real tem (conferidas em 23/12/2026)
    page.evaluate("""() => {
      window.__msgs.length = 0;
      window.__cliques = [];
      const item = (nome, icone, extra = '') => {
        const e = document.createElement('yt-list-item-view-model');
        e.style.display = 'block';
        e.innerHTML = extra || `<button>${nome}</button>`;
        if (icone) e.data = { leadingImage: { sources: [{ clientResource: { imageName: icone } }] } };
        e.addEventListener('click', () => window.__cliques.push(nome));
        return e;
      };
      const botao = (nome, texto) => {
        const e = document.createElement('button-view-model');
        e.style.display = 'block';
        e.data = { iconName: nome };
        e.innerHTML = `<button>${texto}</button>`;
        e.addEventListener('click', () => window.__cliques.push(nome));
        return e;
      };
      document.body.innerHTML = `
        <div id="movie_player"><video></video></div><button class="ytp-unmute">TOQUE PARA ATIVAR SOM</button>
        <h1 class="ytShortsVideoTitleViewModelShortsVideoTitle">Um Short</h1>
        <button class="ytShortsCarouselShortsA11yNavButton">a</button><button class="ytShortsCarouselShortsA11yNavButton" id="proximo">p</button>
        <yt-top-bar-view-model><div class="ytTopBarViewModelTrailingButtons"></div></yt-top-bar-view-model>
        <reel-action-bar-view-model style="display:flex;flex-direction:column">
          <like-button-view-model style="display:block">Gostei</like-button-view-model></reel-action-bar-view-model>
        <bottom-sheet-container style="position:fixed;bottom:0;display:block"></bottom-sheet-container>`;
      const p = document.getElementById('movie_player');
      let mudo = true, q = 'medium';
      Object.assign(p, { isMuted: () => mudo, mute: () => { mudo = true; }, unMute: () => { mudo = false; }, playVideo() {},
        getAvailableQualityLevels: () => ['hd1080', 'hd720', 'medium', 'auto'], getPlaybackQuality: () => q,
        setPlaybackQualityRange: (a) => { q = a === 'auto' ? 'medium' : a; } });
      const barra = document.querySelector('reel-action-bar-view-model');
      barra.append(botao('SHORTS_COMMENT', '239'), botao('SHORTS_SHARE', 'Compartilhar'), botao('SHORTS_REMIX', 'Remixes'));
      const mais = botao('MORE_VERT', 'mais');
      document.querySelector('.ytTopBarViewModelTrailingButtons').append(botao('SEARCH', 'lupa'), mais);
      document.getElementById('proximo').addEventListener('click', () => window.__cliques.push('proximo'));
      window.__abrirMenu = (interno) => {
        const folha = document.querySelector('bottom-sheet-container');
        const lista = document.createElement(interno);
        lista.append(item('Descrição', 'ALIGN_LEFT'), item('Salvar na playlist', 'BOOKMARK_BORDER'), item('Legendas', 'CLOSED_CAPTION'),
          item('Faixa de áudio', 'PERSON_RADAR'), item('Velocidade', 'SPEEDOMETER'), item('Não tenho interesse', 'NOT_INTERESTED'),
          item('Não recomendar este canal', 'REMOVE'), item('Denunciar', 'FLAG'), item('Enviar feedback', ''),
          item('Abrir no app', '', '<a href="intent://x">Abrir no app</a>'));
        folha.replaceChildren(lista);
        history.pushState(null, '', '#bottom-sheet');
      };
      window.addEventListener('popstate', () => document.querySelector('bottom-sheet-container').replaceChildren());
      mais.addEventListener('click', () => window.__abrirMenu('yt-list-view-model'));
      history.pushState(null, '', '/shorts/bbbbbbbbbbb');
      document.querySelector('video').dispatchEvent(new Event('playing'));
    }""")
    # som: começa ligado, mesmo que o YouTube comece mudo; o botão desliga e liga
    mudo = lambda: page.evaluate("document.getElementById('movie_player').isMuted()")
    expect(page.locator('#ld-som')).to_have_attribute('data-icone', 'som')
    assert not mudo()
    page.click('#ld-som')
    expect(page.locator('#ld-som')).to_have_attribute('aria-label', 'Ativar o som')
    assert mudo()
    page.evaluate("document.querySelector('video').dispatchEvent(new Event('playing'))")  # Short seguinte: continua mudo
    assert mudo()
    time.sleep(0.7)
    page.click('#ld-som')
    assert not mudo()
    expect(page.locator('.ytp-unmute')).to_be_hidden()
    # lateral: Gostei, Salvar, comentários, Compartilhar; sem Remixes
    a_vista = lambda q: page.evaluate("""(q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((e) => e.innerText.trim().split('\\n')[0])""", q)
    assert a_vista('reel-action-bar-view-model > *') == ['Gostei', 'Salvar', '239', 'Compartilhar'], a_vista('reel-action-bar-view-model > *')
    # compartilhar pelo Android
    page.locator('reel-action-bar-view-model button', has_text='Compartilhar').click()
    assert json.loads(page.evaluate('window.__msgs')[-1]) == {'acao': 'compartilhar', 'id': 'bbbbbbbbbbb', 'titulo': 'Um Short'}
    assert 'SHORTS_SHARE' not in page.evaluate('window.__cliques')
    # P39: comentários vão para a janela do app; o painel do YouTube só abre como reserva, se o app pedir
    page.locator('reel-action-bar-view-model button', has_text='239').click()
    assert json.loads(page.evaluate('window.__msgs')[-1]) == {'acao': 'comentarios', 'id': 'bbbbbbbbbbb'}
    assert 'SHORTS_COMMENT' not in page.evaluate('window.__cliques')
    page.evaluate('window.__ldComentariosDoYoutube()')
    assert page.evaluate("window.__cliques.filter((c) => c === 'SHORTS_COMMENT').length") == 1
    qtd = page.evaluate('window.__msgs.length')
    page.locator('reel-action-bar-view-model button', has_text='239').click()  # depois da reserva, volta a ser do app
    assert page.evaluate('window.__msgs.length') == qtd + 1
    # menu na ordem do app oficial, nos dois formatos que o YouTube usa
    ordem = ['Descrição', 'Ocultar interface', 'Rolagem automática', 'Legendas', 'Qualidade', 'Não tenho interesse',
             'Não recomendar este canal', 'Denunciar', 'Enviar feedback']
    for interno in ('div', 'yt-list-view-model'):
        page.evaluate('(t) => window.__abrirMenu(t)', interno)
        assert a_vista('.ld-menu > *') == ordem, a_vista('.ld-menu > *')
        page.evaluate('history.back()')
        expect(page.locator('.ld-menu')).to_have_count(0)
    # qualidade
    page.evaluate("window.__abrirMenu('div')")
    expect(page.locator('.ld-item-qualidade')).to_contain_text('Automático (360p)')
    page.click('.ld-item-qualidade')
    page.locator('#ld-folha .ld-item', has_text='1080p').click()
    expect(page.locator('#ld-folha')).to_have_count(0)
    assert page.evaluate("document.getElementById('movie_player').getPlaybackQuality()") == 'hd1080'
    # ocultar interface: um toque traz de volta; o voltar do celular também
    page.evaluate("window.__abrirMenu('div')")
    page.click('.ld-item-ocultar')
    expect(page.locator('#ld-som')).to_be_hidden()
    page.mouse.click(200, 500)
    expect(page.locator('#ld-som')).to_be_visible()
    assert page.evaluate('window.__ldShortsVoltar()') is False
    # rolagem automática: só com a chave ligada, quando o Short recomeça
    volta = """() => { const v = document.querySelector('video'); let t = 0; window.__cliques.length = 0;
      Object.defineProperty(v, 'duration', { value: 20, configurable: true });
      Object.defineProperty(v, 'currentTime', { get: () => t, configurable: true });
      for (const x of [19.8, 0.1]) { t = x; v.dispatchEvent(new Event('timeupdate')); } return window.__cliques.slice(); }"""
    assert page.evaluate(volta) == []
    page.evaluate("window.__abrirMenu('div')")
    page.click('.ld-item-rolagem')
    expect(page.locator('.ld-item-rolagem')).to_have_attribute('aria-checked', 'true')
    assert page.evaluate(volta) == []  # com o menu aberto, espera
    page.evaluate('history.back()')
    expect(page.locator('.ld-menu')).to_have_count(0)
    page.evaluate('window.__ldComentariosAbertos(true)')  # P39: com os comentários do app por cima, espera
    assert page.evaluate(volta) == []
    page.evaluate('window.__ldComentariosAbertos(false)')
    assert page.evaluate(volta) == ['proximo']
    # Salvar: usa o item do menu do YouTube
    page.click('.ld-salvar')
    esperar(lambda: 'Salvar na playlist' in page.evaluate('window.__cliques'), msg='salvar')
    # saiu dos Shorts: nada fica para trás
    page.evaluate("history.pushState(null, '', '/')")
    expect(page.locator('#ld-som')).to_have_count(0)
    assert page.evaluate("document.documentElement.classList.contains('ld-shorts')") is False
    assert not erros, erros
    ctx.close()


@caso('8. Recarregar: vídeo na biblioteca, posição e ajustes mantidos')
def t_recarregar(page, url):
    page.locator('#titulo-video').click()
    page.keyboard.press(']')  # 1,25× para conferir que fica salvo
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1.25, msg='1,25×')
    page.keyboard.press('Space') if estado(page) == 1 else None
    esperar(lambda: estado(page) == 2, msg='pausado para salvar')
    pos = tempo(page)
    time.sleep(0.4)
    page.reload()
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    item = page.locator('.item-bib')
    expect(item).to_have_count(1)
    expect(item.locator('.titulo')).to_have_text('Vídeo de teste')
    expect(item.locator('.detalhe')).to_contain_text('parou em')
    item.locator('.abrir-item').click()
    expect(page.locator('#tela-assistir')).to_be_visible()
    esperar(lambda: page.evaluate('window.__ld.S.pronto'), msg='pronto')
    t = tempo(page)
    assert abs(t - max(0, pos - 2)) < 0.6, (t, pos)
    esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == 1.25, msg='velocidade salva')
    # botão voltar do navegador volta para a biblioteca
    page.go_back()
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    item.locator('.abrir-item').click()
    expect(page.locator('#tela-assistir')).to_be_visible()
    page.click('#btn-voltar')
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    page.evaluate("localStorage.setItem('ld.ajustes', JSON.stringify({...JSON.parse(localStorage.getItem('ld.ajustes')), velocidade: 1}))")


@caso('9. Exportar e importar a biblioteca')
def t_backup(page, url, pasta):
    page.reload()
    with page.expect_download() as info:
        page.click('#btn-exportar')
    down = info.value
    assert down.suggested_filename.startswith('legenda-dupla-backup-') and down.suggested_filename.endswith('.json')
    caminho = os.path.join(pasta, down.suggested_filename)
    down.save_as(caminho)
    with open(caminho, encoding='utf-8') as f:
        dados = json.load(f)
    assert dados['versao'] == 1 and len(dados['videos']) == 1 and dados['videos'][0]['id'] == ID
    assert dados['videos'][0]['traducao']['falas'][0]['t'] == 'Linha 1 do teste, com ação.'
    # apagar (confirmação na própria página)
    page.click('.item-bib .menu-item .btn-topo')
    page.click('.menu-item-opcoes button:has-text("Apagar")')
    expect(page.locator('#dialogo')).to_be_visible()
    page.click('#dialogo-ok')
    expect(page.locator('.item-bib')).to_have_count(0)
    # importar
    page.click('#btn-importar')
    page.check('#dialogo-extra input[type="checkbox"]')
    with page.expect_file_chooser() as fc:
        page.click('#dialogo-ok')
    fc.value.set_files(caminho)
    expect(page.locator('#toast')).to_contain_text('Importados 1 vídeo, 0 já existiam.')
    expect(page.locator('.item-bib')).to_have_count(1)
    # importar de novo: já existia
    page.click('#btn-importar')
    with page.expect_file_chooser() as fc:
        page.click('#dialogo-ok')
    fc.value.set_files(caminho)
    expect(page.locator('#toast')).to_contain_text('Importados 0 vídeos, 1 já existia.')
    # renomear
    page.click('.item-bib .menu-item .btn-topo')
    page.click('.menu-item-opcoes button:has-text("Renomear")')
    page.fill('#dialogo-extra input[type="text"]', 'Aula de motores')
    page.click('#dialogo-ok')
    expect(page.locator('.item-bib .titulo')).to_have_text('Aula de motores')


@caso('9b. Compartilhar do app do YouTube e erro 150')
def t_compartilhar(page, base):
    page.goto(base + f'?mock=1&title=V%C3%ADdeo&text=Assista%20https%3A%2F%2Fyoutu.be%2F{ID}%3Ft%3D1m30s')
    expect(page.locator('#campo-link')).to_have_value(f'https://www.youtube.com/watch?v={ID}&t=90s')
    expect(page.locator('#msg-link')).to_have_text('Link recebido. Agora escolha os arquivos de legenda.')
    assert 'text=' not in page.url
    page.goto(base + '?mock=1&mockErro=150#biblioteca')
    page.locator('.item-bib .abrir-item').click()
    expect(page.locator('#erro-player')).to_be_visible()
    expect(page.locator('#erro-texto')).to_have_text('O dono do vídeo não permite tocar fora do YouTube.')
    expect(page.locator('#erro-abrir-yt')).to_have_attribute('href', f'https://www.youtube.com/watch?v={ID}')


@caso('9d. Link automático: biblioteca, área de transferência e aviso de título; liberar toque')
def t_link_automatico(page, base, en, pt):
    page.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    page.goto(base + '?mock=1')
    # 1) mesmo título de um vídeo da biblioteca: o link entra sozinho
    page.set_input_files('#arq-estudo', [en, pt])
    expect(page.locator('#campo-link')).to_have_value(f'https://www.youtube.com/watch?v={ID}')
    expect(page.locator('#msg-link')).to_contain_text('da sua biblioteca')
    # 2) título novo: usa o link copiado
    pasta = os.path.dirname(en)
    novo = os.path.join(pasta, '[English] Outro vídeo qualquer [DownSub.com].srt')
    shutil.copy(en, novo)
    page.goto(base + '?mock=1')
    page.evaluate("navigator.clipboard.writeText('Veja https://youtu.be/BBBBBBBBBBB?si=x')")
    page.set_input_files('#arq-estudo', [novo])
    expect(page.locator('#campo-link')).to_have_value('https://www.youtube.com/watch?v=BBBBBBBBBBB')
    expect(page.locator('#msg-link')).to_contain_text('do que você copiou')
    # 3) o título do vídeo ("Vídeo de teste") não bate com o do arquivo: aviso
    page.click('#btn-abrir')
    expect(page.locator('#toast')).to_contain_text('parecem ser de outro vídeo')
    page.click('#btn-tocar-grande')
    esperar(lambda: estado(page) == 1, msg='tocando')
    esperar(lambda: page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'auto', msg='gestos')
    page.click('#btn-liberar')
    assert page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'none'
    expect(page.locator('#btn-liberar')).to_have_text('👆10')
    page.click('#btn-liberar')  # tocar de novo cancela
    assert page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'auto'
    page.click('#btn-voltar')


def falso_tradutor(page, falhar=None):
    """Troca o tradutor do Google por um falso: devolve "PT: texto" para cada q."""
    from urllib.parse import parse_qs
    chamadas = []

    def responder(route):
        req = route.request
        q = parse_qs(req.post_data or '').get('q', [])
        chamadas.append(q)
        if falhar and falhar():
            route.fulfill(status=503, body='erro')
            return
        route.fulfill(status=200, content_type='application/json', body=json.dumps([f'PT: {t}' for t in q]),
                      headers={'Access-Control-Allow-Origin': '*'})
    page.route('https://translate.googleapis.com/**', responder)
    return chamadas


@caso('9c. Só a legenda estudada: tradução automática fala por fala, com cache')
def t_traducao_auto(page, base, en):
    estado_falha = {'falhar': True}
    chamadas = falso_tradutor(page, lambda: estado_falha['falhar'])
    page.goto(base + '?mock=1')
    page.fill('#campo-link', 'https://youtu.be/CCCCCCCCCCC')
    page.set_input_files('#arq-estudo', [en])
    expect(page.locator('#info-traducao')).to_have_text('Sem arquivo: o app traduz sozinho (Português).')
    page.click('#btn-abrir')
    # 1) o tradutor falha: aviso e botão para tentar de novo
    expect(page.locator('#aviso-legenda')).to_contain_text('Não consegui traduzir', timeout=15000)
    expect(page.locator('#btn-tentar-traducao')).to_be_visible()
    estado_falha['falhar'] = False
    page.click('#btn-tentar-traducao')
    expect(page.locator('#aviso-legenda')).to_contain_text('Tradução automática (Português)', timeout=8000)
    page.click('#btn-tocar-grande')
    esperar(lambda: estado(page) == 1, msg='tocando')
    page.evaluate('window.__ld.S.player.irPara(22.6)')  # fala 11
    expect(page.locator('#caixa-l1')).to_have_text('Line 11 of the test, with words.')
    expect(page.locator('#caixa-l2')).to_have_text('PT: Line 11 of the test, with words.')
    # cada fala tem a tradução dela, no mesmo tempo
    pares = page.evaluate('window.__ld.S.unidades.map(u => [u.texto, u.trad])')
    assert len(pares) == 40 and all(b == 'PT: ' + a for a, b in pares), pares[:3]
    # o ajuste de sincronia da tradução some (ela anda junto com a legenda)
    page.click('#btn-ajustes')
    expect(page.locator('.ajuste-sinc[data-alvo="ajusteTraducao"]')).to_be_hidden()
    page.click('#btn-fechar-ajustes')
    # 2) reabrir: usa o que já foi traduzido, sem pedir de novo
    n = len(chamadas)
    page.click('#btn-voltar')
    page.locator('.item-bib .abrir-item').first.click()
    expect(page.locator('#aviso-legenda')).to_contain_text('Tradução automática (Português)')
    time.sleep(0.5)
    assert len(chamadas) == n, (len(chamadas), n)
    # 3) "Não traduzir" tira a segunda linha
    page.click('#btn-ajustes')
    page.select_option('[data-ajuste="destino"]', 'nao')
    page.click('#btn-fechar-ajustes')
    page.evaluate('window.__ld.S.player.irPara(22.6)')
    expect(page.locator('#caixa-l2')).to_be_hidden()
    page.click('#btn-ajustes')
    page.select_option('[data-ajuste="destino"]', 'pt')
    page.click('#btn-fechar-ajustes')
    expect(page.locator('#aviso-legenda')).to_contain_text('Tradução automática (Português)', timeout=8000)
    page.click('#btn-voltar')
    page.unroute('https://translate.googleapis.com/**')


@caso('9e. Botão de legenda dupla: um arquivo com os dois idiomas')
def t_dupla(page, base, pasta):
    blocos = []
    for i in range(12):
        s = 0.5 + i * 2.2
        blocos.append(f'{i + 1}\n{ts(s)} --> {ts(s + 2)}\nNúmero {i + 1}, não é?\nNumber {i + 1}, is it not?\n')
    caminho = os.path.join(pasta, '[Bilingual] Vídeo duplo.srt')
    with open(caminho, 'w', encoding='utf-8') as f:
        f.write('\n'.join(blocos))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', 'https://youtu.be/DDDDDDDDDDD')
    page.set_input_files('#arq-dupla', [caminho])
    expect(page.locator('#info-estudo')).to_contain_text('(parte do idioma estudado) — inglês · 12 falas lidas')
    expect(page.locator('#info-traducao')).to_contain_text('(parte da tradução) — português · 12 falas lidas')
    page.click('#btn-abrir')
    page.click('#btn-tocar-grande')
    esperar(lambda: estado(page) == 1, msg='tocando')
    page.evaluate('window.__ld.S.player.irPara(3)')
    expect(page.locator('#caixa-l1')).to_have_text('Number 2, is it not?')
    expect(page.locator('#caixa-l2')).to_have_text('Número 2, não é?')
    page.click('#btn-voltar')
    # arquivo com um idioma só: erro claro
    page.set_input_files('#arq-dupla', [os.path.join(pasta, '[English] Vídeo de teste [DownSub.com].srt')])
    expect(page.locator('#info-estudo')).to_contain_text('não tem dois idiomas')
    expect(page.locator('#btn-abrir')).to_be_disabled()


@caso('11. Protótipo Android: lista vazia, captura simulada do gancho e relatório')
def t_prototipo(page, base):
    page.goto(base + 'prototipo.html?teste=1&app=android&gancho=true&ponte=false&wv=130')
    expect(page.locator('#info')).to_contain_text('Aberto pelo app Android')
    expect(page.locator('#campo-link')).to_have_value(re.compile(r'youtube\.com/watch\?v='))
    expect(page.locator('#btn-pegar')).to_be_disabled()
    corpo = json.dumps({'events': [
        {'tStartMs': 1200, 'dDurationMs': 2300, 'segs': [{'utf8': 'Olá'}, {'utf8': ' mundo'}]},
        {'tStartMs': 4000, 'dDurationMs': 1500, 'segs': [{'utf8': 'ação'}]},
    ]})
    page.evaluate("""(corpo) => window.postMessage({ ldLegenda: true, via: 'xhr', status: 200, texto: corpo,
        url: 'https://www.youtube.com/api/timedtext?v=abc&lang=en&kind=asr&tlang=pt&fmt=json3&pot=XYZ' }, '*')""", corpo)
    expect(page.locator('.captura.boa')).to_have_count(1)
    expect(page.locator('.captura.boa')).to_contain_text('2 falas')
    expect(page.locator('.captura.boa')).to_contain_text('tradução pt')
    expect(page.locator('.captura.boa .falas li').first).to_contain_text('Olá mundo')
    # resposta vazia (sem token): aparece como problema
    page.evaluate("""() => window.postMessage({ ldLegenda: true, via: 'xhr', status: 200, texto: '',
        url: 'https://www.youtube.com/api/timedtext?v=abc&lang=en' }, '*')""")
    expect(page.locator('.captura.vazia')).to_have_count(1)
    # 429 (excesso de pedidos): recusado, mesmo com texto
    page.evaluate("""() => window.postMessage({ ldLegenda: true, via: 'xhr', status: 429, texto: '<html><p>unusual traffic</p></html>',
        url: 'https://www.youtube.com/api/timedtext?v=abc&lang=en&tlang=pt' }, '*')""")
    expect(page.locator('.captura.vazia', has_text='recusou')).to_have_count(1)
    expect(page.locator('.captura.boa')).to_have_count(1)
    page.evaluate("window.ldNativoViu('https://www.youtube.com/api/timedtext?v=abc&lang=fr&pot=1')")
    expect(page.locator('#msg-vistos')).to_contain_text('1.')
    rel = page.locator('#relatorio').input_value()
    assert 'Capturas: 3' in rel and 'versão do teste 2' in rel and 'token sim' in rel and 'Pedidos de legenda vistos pelo Android: 1' in rel, rel


@caso('12. App Android: janela de carregar a legenda, escolha do idioma, legenda do YouTube e tradução do app')
def t_android(browser, base):
    from urllib.parse import quote
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android')
    expect(page.locator('#dica-android')).to_be_visible()
    page.fill('#campo-link', 'https://youtu.be/CCCCCCCCCCC')
    expect(page.locator('#btn-abrir')).to_be_enabled()  # sem arquivo: basta o link
    page.click('#btn-abrir')
    # logo ao abrir: o vídeo fica coberto pela roda girando, sem o botão "Tocar"
    expect(page.locator('#video-preparando')).to_be_visible()
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    # o player só informa as legendas depois de começar: o vídeo toca sem som atrás da janela
    expect(page.locator('#tela-idioma')).to_be_visible()
    assert page.evaluate('window.__ld.S.player.mudo') is True
    assert page.evaluate('window.__ld.S.yt.preparando') is True
    # com a janela de escolha aberta, o vídeo fica parado (só começa depois de "Começar")
    esperar(lambda: estado(page) != 1, msg='pausado na escolha')
    t_escolha = tempo(page)
    time.sleep(0.6)
    assert estado(page) != 1 and abs(tempo(page) - t_escolha) < 0.05, (estado(page), tempo(page), t_escolha)
    expect(page.locator('#video-preparando')).to_be_visible()
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    # sugerida: inglês feita por pessoa (a automática indica o idioma falado)
    expect(page.locator('#sel-legenda-video')).to_have_value('1')
    expect(page.locator('#sel-legenda-video option')).to_have_text(['Inglês (automática)', 'Inglês', 'Português (Brasil)'])
    expect(page.locator('#sel-traducao-video')).to_have_value('pt')
    os.makedirs(CAPTURAS, exist_ok=True)
    page.screenshot(path=os.path.join(CAPTURAS, 'android-escolha-idioma.png'))
    page.click('#idioma-ok')
    expect(page.locator('#tela-idioma')).to_be_hidden()
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 40, msg='legenda aplicada')
    assert 'falas' not in (page.locator('#toast').text_content() or '')  # sem aviso da quantidade de falas
    expect(page.locator('#tela-carregando')).to_be_hidden()
    # a legenda do "anúncio" (outro vídeo) foi ignorada
    assert page.evaluate('window.__ld.S.unidades.length') == 40
    assert page.evaluate('window.__ld.S.registro.estudo.origem') == 'youtube'
    assert page.evaluate('window.__ld.S.player.legendasEscondidas') is True
    # com a legenda pronta: volta ao começo, com som, tocando
    assert page.evaluate('window.__ld.S.player.mudo') is False
    esperar(lambda: estado(page) == 1, msg='tocando')
    expect(page.locator('#video-preparando')).to_be_hidden()
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    assert tempo(page) < 2, tempo(page)
    expect(page.locator('#caixa-l1')).to_contain_text('from YouTube')
    expect(page.locator('#caixa-l2')).to_contain_text('PT: Line')  # tradução do app
    page.screenshot(path=os.path.join(CAPTURAS, 'android-assistir.png'))
    # trocar o idioma pelo ⚙ Ajustes
    page.click('#btn-ajustes')
    # um bloco só: "Idioma do vídeo" (lista das legendas, com a atual marcada) e "Traduzir para"
    expect(page.locator('#sel-legenda-ajustes')).to_be_visible()
    expect(page.locator('#sel-legenda-ajustes option')).to_have_text(['Inglês (automática)', 'Inglês', 'Português (Brasil)'])
    expect(page.locator('#sel-legenda-ajustes')).to_have_value('1')
    page.wait_for_timeout(300)  # fim da animação do painel
    page.screenshot(path=os.path.join(CAPTURAS, 'android-ajustes-legenda.png'))
    page.select_option('#sel-legenda-ajustes', '0')  # troca direto, sem a janela de escolha
    expect(page.locator('#painel-ajustes')).to_be_hidden()
    expect(page.locator('#tela-idioma')).to_be_hidden()
    esperar(lambda: page.evaluate('window.__ld.S.registro.estudo.arquivo').startswith('[English (auto-generated)]'), msg='trocou para a automática')
    assert page.evaluate('window.__ld.S.frases') is True  # automática: frases montadas
    page.click('#btn-ajustes')
    expect(page.locator('#sel-legenda-ajustes')).to_have_value('0')  # a atual (automática) marcada
    page.click('#btn-fechar-ajustes')
    # selo dos botões: no meio do vídeo, com o ícone do botão
    page.click('#btn-modo-legenda')
    expect(page.locator('#selo-controle')).to_have_class(re.compile('visivel'))
    expect(page.locator('#selo-controle .selo-texto')).to_have_text(re.compile('Lista|Uma fala por vez'))
    expect(page.locator('#selo-controle .selo-icone svg')).to_have_count(1)
    caixa_selo = page.locator('#selo-controle').bounding_box()
    caixa_video = page.locator('#area-video').bounding_box()
    assert caixa_video['y'] <= caixa_selo['y'] and caixa_selo['y'] + caixa_selo['height'] <= caixa_video['y'] + caixa_video['height'], (caixa_selo, caixa_video)
    page.wait_for_timeout(250)  # fim da animação do selo
    page.screenshot(path=os.path.join(CAPTURAS, 'android-selo-controle.png'))
    page.click('#btn-modo-legenda')
    # volta para a biblioteca: o vídeo ficou salvo e reabre sem perguntar
    page.click('#btn-voltar')
    expect(page.locator('.item-bib')).to_have_count(1)
    page.fill('#campo-link', 'https://youtu.be/CCCCCCCCCCC')
    page.click('#btn-abrir')
    esperar(lambda: page.evaluate('window.__ld.S.unidades.length') > 0, msg='reabriu com a legenda salva')
    time.sleep(0.8)
    expect(page.locator('#tela-idioma')).to_be_hidden()
    expect(page.locator('#tela-carregando')).to_be_hidden()
    page.click('#btn-voltar')
    # compartilhar do app do YouTube: abre direto e pergunta o idioma; "Voltar" sai do vídeo sem salvar
    page.goto(base + '?mock=1&text=' + quote('Olha https://youtu.be/DDDDDDDDDDD'))
    expect(page.locator('#tela-assistir')).to_be_visible()
    expect(page.locator('#tela-idioma')).to_be_visible()
    page.click('#idioma-cancelar')
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    expect(page.locator('.item-bib')).to_have_count(1)
    assert not erros, erros
    ctx.close()


@caso('12b. App novo: YouTube na tela inicial, sem arquivos, sem legenda, anúncio com Pular e voltar')
def t_app_novo(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    msgs = lambda: page.evaluate('window.__msgs')
    page.goto(base + '?mock=1&app=android&apk=4')
    # "Meus vídeos": nada de arquivos, link, busca ou DownSub
    for sel in ['#area-novo', '#area-busca', '#btn-ajuda', '#zona-arquivos']:
        expect(page.locator(sel)).to_be_hidden()
    expect(page.locator('#btn-ir-youtube')).to_be_visible()
    assert page.locator('#t-continuar').inner_text() == 'Meus vídeos'
    assert 'Toque em YouTube' in page.locator('#biblioteca-vazia').inner_text()
    os.makedirs(CAPTURAS, exist_ok=True)
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-meus-videos-vazio.png'))
    page.click('#btn-ir-youtube')
    assert msgs()[-1] == {'acao': 'youtube', 'url': ''}, msgs()
    assert page.evaluate('window.ldVoltar()') == 'nao'  # na lista: o app volta ao YouTube

    # vídeo sem legenda nenhuma
    page.goto(base + '?mock=1&app=android&apk=4&mockSemLegenda=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=GGGGGGGGGGG')")
    expect(page.locator('#tela-carregando')).to_be_visible()
    expect(page.locator('#carregando-titulo')).to_have_text('Carregando a legenda…')
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-carregando.png'))
    expect(page.locator('#carregando-titulo')).to_have_text('Este vídeo não tem legenda', timeout=15000)
    expect(page.locator('#carregando-sem')).to_be_visible()
    expect(page.locator('#carregando-voltar')).to_have_text('Voltar ao YouTube')
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-sem-legenda.png'))
    expect(page.locator('#carregando-diag')).to_be_visible()
    page.click('#carregando-diag')
    expect(page.locator('#toast')).to_contain_text('Diagnóstico copiado')
    diag = page.evaluate('window.__ld.textoDiagnostico()')
    assert 'resposta SEM legendas' in diag and 'Gancho v2' in diag, diag
    n = len(msgs())
    page.click('#carregando-voltar')
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    assert [m for m in msgs()[n:] if m.get('acao') not in ('telaLigada', 'telaPronta')] == [{'acao': 'youtube', 'url': ''}], msgs()[n:]
    expect(page.locator('.item-bib')).to_have_count(0)  # não entra em "Meus vídeos"

    # anúncio que ignora o clique por código: o app toca de verdade no "Pular"
    page.goto(base + '?mock=1&app=android&apk=4&mockAnuncio=teimoso')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HHHHHHHHHHH')")
    expect(page.locator('#tela-carregando')).to_be_visible()
    expect(page.locator('#carregando-texto')).to_contain_text('anúncio')
    expect(page.locator('#carregando-pular')).to_be_visible()
    expect(page.locator('#selo-anuncio')).to_be_visible()
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-anuncio.png'))
    n = len(msgs())
    page.click('#carregando-pular')
    esperar(lambda: any(m.get('acao') == 'tocar' for m in msgs()[n:]), limite=3, msg='toque nativo pedido')
    toque = [m for m in msgs()[n:] if m.get('acao') == 'tocar'][0]
    r = page.evaluate("(() => { const r = window.__ld.S.player.retangulo(); return { l: r.left, t: r.top }; })()")
    assert abs(toque['x'] - (r['l'] + 245)) < 1 and abs(toque['y'] - (r['t'] + 165)) < 1, (toque, r)
    assert toque['largura'] == 412, toque
    assert page.evaluate('window.__ld.S.player.pedidosPular') == 1
    # o anúncio de teste acaba sozinho: a legenda carrega e o vídeo começa do início, com som
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=8000)
    expect(page.locator('#selo-anuncio')).to_be_hidden()
    expect(page.locator('#idioma-cancelar')).to_have_text('Voltar ao YouTube')
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 40, msg='legenda aplicada')
    assert 'falas' not in (page.locator('#toast').text_content() or '')  # sem aviso da quantidade de falas
    esperar(lambda: estado(page) == 1, msg='tocando')
    assert page.evaluate('window.__ld.S.player.mudo') is False
    expect(page.locator('#btn-liberar')).to_be_hidden()  # sem a mãozinha no app novo
    expect(page.locator('#btn-voltar')).to_have_attribute('aria-label', 'Voltar ao YouTube')
    page.screenshot(path=os.path.join(CAPTURAS, 'app-novo-assistir.png'))
    # o voltar do celular fecha o menu e depois sai do vídeo, de volta ao YouTube
    page.click('#btn-traducao')
    assert page.evaluate('window.ldVoltar()') == 'ok'
    expect(page.locator('#menu-traducao')).to_be_hidden()
    n = len(msgs())
    assert page.evaluate('window.ldVoltar()') == 'ok'
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    esperar(lambda: {'acao': 'youtube', 'url': ''} in msgs()[n:], limite=3, msg='voltou ao YouTube')
    expect(page.locator('.item-bib')).to_have_count(1)
    expect(page.locator('#lista-biblioteca .item-bib button.btn-topo')).to_have_count(1)
    page.click('#lista-biblioteca .item-bib button.btn-topo')
    expect(page.locator('.menu-item-opcoes button')).to_have_text(['Renomear', 'Apagar'])
    assert page.evaluate("getComputedStyle(document.querySelector('.menu-item-opcoes')).animationName") == 'tr-menu-entra'  # P42
    page.keyboard.press('Escape')
    page.click('body', position={'x': 5, 'y': 5})

    # anúncio comum: o clique do gancho basta
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=IIIIIIIIIII')")
    expect(page.locator('#tela-carregando')).to_be_visible()
    page.goto(base + '?mock=1&app=android&apk=4&mockAnuncio=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=IIIIIIIIIII')")
    expect(page.locator('#carregando-pular')).to_be_visible()
    n = len(msgs())
    page.click('#carregando-pular')
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=3000)
    assert not any(m.get('acao') == 'tocar' for m in msgs()[n:]), msgs()[n:]

    # "Meus vídeos" com um vídeo aberto: fecha o vídeo e mostra a lista
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 40, msg='legenda aplicada')
    assert 'falas' not in (page.locator('#toast').text_content() or '')  # sem aviso da quantidade de falas
    page.evaluate('window.ldMostrarBiblioteca()')
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    time.sleep(0.4)  # o painel de ajustes termina de descer (0,25 s)
    expect(page.locator('.item-bib')).to_have_count(2)
    # P36: vídeo aberto pela lista: a seta do topo e o voltar do celular levam ao YouTube, uma vez só, e a
    # lista só aparece por baixo depois que o YouTube cobriu a tela
    page.evaluate('''() => {
      const antes = window.LDNativo.postMessage;
      window.LDNativo.postMessage = (m) => {
        if (JSON.parse(m).acao === 'youtube') window.__listaAoSair = !document.querySelector('#tela-biblioteca').hidden;
        antes(m);
      };
    }''')
    for sair in (lambda: page.click('#btn-voltar'), lambda: page.evaluate('window.ldVoltar()')):
        page.locator('.item-bib .abrir-item').first.click()
        expect(page.locator('#tela-assistir')).to_be_visible()
        expect(page.locator('#btn-voltar')).to_have_attribute('aria-label', 'Voltar ao YouTube')
        n = len(msgs())
        sair()
        esperar(lambda: any(m.get('acao') == 'youtube' for m in msgs()[n:]), limite=3, msg='voltou ao YouTube')
        assert page.evaluate('window.__listaAoSair') is False
        expect(page.locator('#tela-biblioteca')).to_be_visible()
        time.sleep(0.3)
        assert [m for m in msgs()[n:] if m.get('acao') == 'youtube'] == [{'acao': 'youtube', 'url': ''}], msgs()[n:]
        assert page.evaluate('window.__ld.S.registro') is None
    assert not erros, erros
    ctx.close()


@caso('12c. Vídeo só com legenda automática: a API do iframe não mostra, o gancho mostra e baixa')
def t_so_automatica(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android&apk=5&mockSoAsr=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=JJJJJJJJJJJ')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    expect(page.locator('#sel-legenda-video option')).to_have_text(['Inglês (automática)'])
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 30, msg='legenda aplicada')
    assert 'falas' not in (page.locator('#toast').text_content() or '')  # sem aviso da quantidade de falas
    assert page.evaluate('window.__ld.S.registro.estudo.arquivo').startswith('[English (auto-generated)]')
    esperar(lambda: estado(page) == 1, msg='tocando')
    expect(page.locator('#caixa-l1')).to_contain_text('from YouTube', timeout=4000)
    assert not erros, erros
    ctx.close()


@caso('12f. Velocidade de 0,05 em 0,05 abaixo de 1× (gancho v5); acima, as do YouTube')
def t_velocidade_fina(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android&apk=8&mockSoAsr=1&mockVelFina=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=KKKKKKKKKKK')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.click('#idioma-ok')
    esperar(lambda: estado(page) == 1, msg='tocando')
    page.click('#btn-ajustes')
    chips = vel_lista(page)
    lentas = [f'0,{k:02d}×' for k in range(60, 100, 5)]  # nada abaixo de 0,60×
    assert chips == lentas + ['1×', '1,25×', '1,5×', '1,75×', '2×'], chips
    for r, v in (('0,95×', 0.95), ('0,70×', 0.7), ('1,5×', 1.5)):
        vel_escolher(page, r)
        esperar(lambda: page.evaluate('window.__ld.S.velConfirmada') == v, msg=f'barra {r}')
        expect(page.locator('#valor-velocidade')).to_have_text(r)
    assert page.evaluate('window.__ld.S.ajustes.velocidade') == 1.5
    assert not erros, erros
    ctx.close()


@caso('12e. Vídeo com dublagem automática: a legenda sugerida é a do áudio original; tradução no idioma do celular')
def t_dublado(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android&apk=7&mockDublado=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=DUBDUBDUB00')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    expect(page.locator('#sel-legenda-video option')).to_have_text(['Alemão (automática)', 'Inglês (automática)'])
    expect(page.locator('#sel-legenda-video')).to_have_value('1')  # inglês: o áudio original
    expect(page.locator('#idioma-dica-audio')).to_have_text('Pré-selecionada pelo áudio do vídeo: Inglês.')
    expect(page.locator('#sel-traducao-video')).to_have_value('pt')  # idioma do celular
    assert page.locator('#sel-traducao-video option').count() > 130
    assert page.locator('[data-ajuste="destino"] option').count() > 130
    page.screenshot(path=os.path.join(CAPTURAS, 'android-dublado-escolha.png'))
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 30, msg='legenda aplicada')
    assert page.evaluate('window.__ld.S.registro.estudo.idioma') == 'en'
    assert page.evaluate('window.__ld.S.ajustes.destinoManual') is False  # não mexeu na lista: segue o celular
    expect(page.locator('#caixa-l2')).to_contain_text('PT:', timeout=6000)
    # ícone A–B com o símbolo de loop em volta
    assert page.locator('#btn-ab svg path').count() == 1 and page.locator('#btn-ab svg text').text_content() == 'A-B'
    # Dicas no lugar de Gestos
    page.click('#btn-ajustes')
    expect(page.locator('#painel-ajustes h3', has_text='Dicas')).to_be_visible()
    assert page.locator('#painel-ajustes h3', has_text='Gestos').count() == 0
    # mudar a tradução nos Ajustes vira escolha da pessoa
    page.select_option('[data-ajuste="destino"]', 'ja')
    assert page.evaluate('window.__ld.S.ajustes.destinoManual') is True
    page.click('#btn-fechar-ajustes')
    assert not erros, erros
    ctx.close()


@caso('12g. Pontuação melhorada: baixar o pacote na escolha do idioma, pontuar antes de começar, apagar nos Ajustes')
def t_pontuacao_modelo(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    # O Hugging Face vira o modelo falso (mesmas entradas e saídas do de verdade; tests/fixtures/modelo)
    pasta_modelo = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'modelo')
    baixados = []

    def hf(route):
        url = route.request.url
        if not baixados:  # a 1ª tentativa falha (internet caiu): o cartão avisa e oferece baixar de novo
            baixados.append('falhou')
            route.fulfill(status=503, body='')
            return
        baixados.append(url.rsplit('/', 1)[-1])
        arq = 'falso.onnx' if url.endswith('.onnx') else 'falso.spmodel'
        with open(os.path.join(pasta_modelo, arq), 'rb') as f:
            route.fulfill(status=200, body=f.read(), headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/octet-stream'})
    page.route('https://huggingface.co/**', hf)
    page.goto(base + '?mock=1&app=android&apk=8&mockSoAsr=1&mockPalavras=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=PONTUA00000')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    cartao = page.locator('#cartao-pontuacao')
    expect(cartao).to_be_visible()
    expect(cartao.locator('.pm-baixar')).to_contain_text('MB')
    expect(cartao.locator('.pm-texto')).to_contain_text('Inglês')
    page.screenshot(path=os.path.join(CAPTURAS, 'android-pontuacao-oferta.png'))
    # o app confere o tamanho exato de cada arquivo: aqui valem os tamanhos do modelo falso
    page.evaluate(f"""(() => {{ const p = window.__ld.PACOTES.en;
      p.bytesModelo = {os.path.getsize(os.path.join(pasta_modelo, 'falso.onnx'))};
      p.bytesSp = {os.path.getsize(os.path.join(pasta_modelo, 'falso.spmodel'))}; }})()""")
    cartao.locator('.pm-baixar').click()
    expect(cartao).to_have_attribute('data-estado', 'erro', timeout=8000)
    expect(cartao.locator('.pm-texto')).to_contain_text('fora do ar')  # explicado, sem código técnico
    assert '503' not in cartao.locator('.pm-texto').inner_text()
    expect(cartao.locator('.pm-baixar')).to_have_text('Tentar de novo')
    cartao.locator('.pm-baixar').click()
    expect(cartao).to_have_attribute('data-estado', 'pronto', timeout=15000)
    expect(page.locator('#pm-usar')).to_be_visible()
    expect(page.locator('#pm-usar input')).to_be_checked()
    assert sorted(baixados) == ['falhou', 'punct_cap_seg_en.onnx', 'spe_32k_lc_en.model'], baixados
    page.wait_for_timeout(200)
    page.screenshot(path=os.path.join(CAPTURAS, 'android-pontuacao-instalada.png'))
    page.click('#idioma-ok')
    # Pontua antes de começar; depois a legenda usa o resultado do modelo
    esperar(lambda: page.evaluate('window.__ld.S.pontuadaModelo') is True, msg='pontuação do modelo aplicada', limite=20)
    n = page.evaluate('window.__ld.S.registro.estudo.pontuacaoModelo.palavras.length')
    assert n == 150, n  # 30 falas de 5 palavras
    expect(page.locator('#aviso-legenda')).to_contain_text('Pontuação melhorada')
    expect(page.locator('#tela-carregando')).to_be_hidden()
    esperar(lambda: estado(page) == 1, msg='tocando')
    # desligar nos Ajustes volta para a pontuação pelas pausas; ligar de novo usa o resultado guardado
    page.click('#btn-ajustes')
    expect(page.locator('#grupo-pontuacao')).to_be_visible()
    linha = page.locator('#grupo-pontuacao [data-pacote="en"]')
    expect(linha).to_have_attribute('data-estado', 'pronto')
    expect(page.locator('#grupo-pontuacao [data-pacote="latinas"] .pm-baixar')).to_be_visible()
    page.locator('#grupo-pontuacao [data-ajuste="pontuacaoModelo"]').uncheck()
    esperar(lambda: page.evaluate('window.__ld.S.pontuadaModelo') is False, msg='desligou')
    page.locator('#grupo-pontuacao [data-ajuste="pontuacaoModelo"]').check()
    esperar(lambda: page.evaluate('window.__ld.S.pontuadaModelo') is True, msg='ligou de novo')
    page.locator('#grupo-pontuacao').screenshot(path=os.path.join(CAPTURAS, 'android-pontuacao-ajustes.png'))
    # apagar o pacote (com confirmação)
    linha.locator('.pm-apagar').click()
    expect(page.locator('#dialogo')).to_be_visible()
    page.click('#dialogo-ok')
    expect(linha).to_have_attribute('data-estado', 'ausente', timeout=5000)
    restam = page.evaluate("caches.open('modelos-pontuacao-v1').then((c) => c.keys()).then((k) => k.length)")
    assert restam == 0, restam  # sem pacote nenhum, o motor também sai
    assert not erros, erros
    ctx.close()


@caso('15b. App Android 9: o download dos pacotes é feito pelo Android (segue em segundo plano)')
def t_pontuacao_nativa(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    pasta_modelo = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'modelo')
    hf_pedidos = []
    page.route('https://huggingface.co/**', lambda route: (hf_pedidos.append(route.request.url), route.abort()))
    # Arquivos "baixados pelo Android": o app entrega cada um num endereço próprio (__ld_modelo/N)
    locais = {}

    def local(route):
        n = route.request.url.split('__ld_modelo/')[1].split('?')[0]
        url = locais.get(n)
        if url is None:
            route.fulfill(status=404, body='')
            return
        if url.endswith('.wasm'):
            caminho = os.path.join(RAIZ, 'vendor', 'ort', 'ort-wasm-simd-threaded.wasm')
        else:
            caminho = os.path.join(pasta_modelo, 'falso.onnx' if url.endswith('.onnx') else 'falso.spmodel')
        with open(caminho, 'rb') as f:
            route.fulfill(status=200, body=f.read(), headers={'Content-Type': 'application/octet-stream'})
    page.route('**/__ld_modelo/**', local)
    page.goto(base + '?mock=1&app=android&apk=9&mockSoAsr=1&mockPalavras=1')
    # ao abrir, a página pergunta ao app se há download em andamento
    esperar(lambda: any(m.get('acao') == 'estadoModelos' for m in page.evaluate('window.__msgs')), msg='pediu o estado')
    page.evaluate("window.ldModelosEstado(JSON.stringify({ estado: 'nada' }))")
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=NATIVO00000')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.evaluate(f"""(() => {{ const p = window.__ld.PACOTES.en;
      p.bytesModelo = {os.path.getsize(os.path.join(pasta_modelo, 'falso.onnx'))};
      p.bytesSp = {os.path.getsize(os.path.join(pasta_modelo, 'falso.spmodel'))}; }})()""")
    cartao = page.locator('#cartao-pontuacao')
    cartao.locator('.pm-baixar').click()
    esperar(lambda: any(m.get('acao') == 'baixarModelos' for m in page.evaluate('window.__msgs')), msg='pediu o download ao app')
    pedido = [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'baixarModelos'][0]
    assert pedido['id'] == 'en' and pedido['nome'], pedido
    urls = [a['url'] for a in pedido['arquivos']]
    assert urls[-1].endswith('.onnx') and urls[-2].endswith('.model'), urls
    assert all(a['bytes'] > 0 for a in pedido['arquivos'])
    total = sum(a['bytes'] for a in pedido['arquivos'])
    expect(cartao).to_have_attribute('data-estado', 'baixando')
    expect(cartao.locator('.pm-texto')).to_contain_text('notificações')
    # andamento vindo do app
    page.evaluate(f"window.ldModelosEstado(JSON.stringify({{ id: 'en', estado: 'baixando', feitos: {total // 2}, total: {total} }}))")
    expect(cartao.locator('.pm-estado')).to_have_text('50%')
    # cancelar: a página pede ao app; o app confirma
    cartao.locator('.pm-cancelar').click()
    esperar(lambda: any(m.get('acao') == 'cancelarModelos' for m in page.evaluate('window.__msgs')), msg='pediu para cancelar')
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'en', estado: 'cancelado' }))")
    expect(cartao).to_have_attribute('data-estado', 'ausente')
    # de novo, agora até o fim: o app avisa "pronto" e a página copia os arquivos para o cache
    page.evaluate('window.__msgs.length = 0')
    cartao.locator('.pm-baixar').click()
    esperar(lambda: any(m.get('acao') == 'baixarModelos' for m in page.evaluate('window.__msgs')), msg='pediu de novo')
    arquivos = []
    for i, a in enumerate(pedido['arquivos']):
        locais[str(i)] = a['url']
        arquivos.append({'url': a['url'], 'bytes': a['bytes'], 'local': f'{base}__ld_modelo/{i}'})
    page.evaluate("(e) => window.ldModelosEstado(JSON.stringify(e))",
                  {'id': 'en', 'estado': 'pronto', 'feitos': total, 'total': total, 'arquivos': arquivos})
    expect(cartao).to_have_attribute('data-estado', 'pronto', timeout=15000)
    esperar(lambda: any(m.get('acao') == 'apagarModelos' for m in page.evaluate('window.__msgs')), msg='pediu para apagar a cópia do app')
    guardados = page.evaluate("caches.open('modelos-pontuacao-v1').then((c) => c.keys()).then((k) => k.map((r) => r.url))")
    assert sorted(guardados) == sorted(urls), guardados  # guardados com o endereço original
    assert not hf_pedidos, hf_pedidos  # a página não baixou nada do Hugging Face
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.pontuadaModelo') is True, msg='pontuação do modelo aplicada', limite=20)
    # erro vindo do app (ex.: sem espaço): o cartão mostra e oferece baixar de novo
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'latinas', estado: 'erro', erro: 'Falta espaço no celular para o pacote.' }))")
    page.click('#btn-ajustes')
    linha = page.locator('#grupo-pontuacao [data-pacote="latinas"]')
    expect(linha).to_have_attribute('data-estado', 'erro')
    expect(linha.locator('.pm-texto')).to_contain_text('Falta espaço')
    assert not erros, erros
    ctx.close()


@caso('16. Celular em inglês: a interface é traduzida (e guardada); legendas e títulos ficam como estão')
def t_interface_idioma(browser, base):
    from urllib.parse import parse_qs
    ctx = browser.new_context(locale='en-US', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    pedidos = []

    def responder(route):
        url = route.request.url
        q = parse_qs(route.request.post_data or '').get('q', [])
        pedidos.append(url)
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps([f'EN: {t}' for t in q]))
    page.route('https://translate.googleapis.com/**', responder)
    page.goto(base + '?mock=1&app=android&apk=7')
    expect(page.locator('#t-continuar .so-app')).to_have_text('EN: Meus vídeos', timeout=6000)
    assert page.evaluate('document.documentElement.lang') == 'en'
    assert any('sl=pt' in u and 'tl=en' in u for u in pedidos), pedidos
    # abre um vídeo: a janela de idioma vem traduzida; a legenda não
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=IIIIIIIIIII')")
    expect(page.locator('#idioma-ok')).to_have_text('EN: Começar', timeout=6000)
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 40, msg='legenda aplicada')
    expect(page.locator('#caixa-l1')).to_contain_text('from YouTube', timeout=4000)
    assert 'EN:' not in page.locator('#caixa-legenda .legenda-meio').inner_text()  # as falas nunca
    expect(page.locator('#btn-inscrever')).to_have_text('EN: Inscrever-se')  # P31: os botões da caixa, sim
    assert page.evaluate('window.__ld.S.ajustes.destino') == 'en'  # tradução no idioma do celular
    # da segunda vez, sem internet: a tradução guardada aparece na hora
    page.unroute('https://translate.googleapis.com/**')
    page.route('https://translate.googleapis.com/**', lambda r: r.abort())
    page.goto(base + '?mock=1&app=android&apk=7')
    expect(page.locator('#t-continuar .so-app')).to_have_text('EN: Meus vídeos', timeout=2000)
    page.screenshot(path=os.path.join(CAPTURAS, 'interface-ingles.png'))
    assert not erros, erros
    ctx.close()


@caso('14. Gancho dentro de um player falso: lista a automática e baixa direto pelo endereço da faixa')
def t_gancho(browser, base):
    import json as _json
    gancho = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'app', 'src', 'main', 'assets', 'gancho.js')
    ctx = browser.new_context()
    ctx.add_init_script(path=gancho)
    page = ctx.new_page()
    vid = 'VVVVVVVVVVV'
    embed = """<!doctype html><html><body><div id="movie_player" class="html5-video-player">
      <button class="ytp-share-button ytp-button">Compartilhar</button><a class="ytp-youtube-button">YouTube</a>
      <div class="ytp-bezel">pausa</div><button class="ytp-large-play-button">play</button>
      <div class="video-ads ytp-ad-module"><button class="ytp-skip-ad-button">Pular</button></div>
      <video id="v"></video></div><script>
      const p = document.getElementById('movie_player');
      p.getVideoData = () => ({ video_id: '%s' });
      // dublagem automática: o player tocava o áudio em alemão; o original é o inglês
      const trilhas = [{ id: 'de-DE.3', displayName: 'Deutsch (Deutschland) (automatisch synchronisiert)', isOriginalTrack: false },
                       { id: 'en.4', displayName: 'English original', isOriginalTrack: true }];
      let atual = trilhas[0];
      p.getAvailableAudioTracks = () => trilhas;
      p.getAudioTrack = () => atual;
      p.setAudioTrack = (t) => { atual = t; window.__trocouAudio = t.id; };
      p.getOption = (m, o, op) => (op && op.includeAsr ? [{ languageCode: 'en', kind: 'asr', languageName: 'English (auto-generated)', vss_id: 'a.en' }] : []);
      // qualidade (P43): a lista só aparece um pouco depois, como no player real
      window.__quais = []; window.__pref = 'auto';
      const nivel = (quality, qualityLabel, isPlayable = true, formatId = null) => ({ quality, qualityLabel, isPlayable, formatId });
      window.__niveis = [];
      setTimeout(() => { window.__niveis = [nivel('hd1080', '1080p Premium', false, '616'), nivel('hd1080', '1080p60'),
        nivel('hd720', '720p60'), nivel('medium', '360p')]; }, 300);
      p.getAvailableQualityData = () => window.__niveis;
      p.getPreferredQuality = () => window.__pref;
      p.getPlaybackQualityLabel = () => (window.__pref === 'auto' ? '360p' : window.__niveis.find((n) => n.isPlayable && n.quality === window.__pref).qualityLabel);
      p.setPlaybackQualityRange = (a, b, f) => { window.__quais.push([a, b, f || '']); window.__pref = a; };
      p.loadModule = () => {};
      p.setOption = (m, o, v) => { window.__faixa = v; }; // este player falso não baixa nada
      fetch('/youtubei/v1/player?prettyPrint=false', { method: 'POST' }).then((r) => r.text());
    </script></body></html>""" % vid
    resposta = {
        'playabilityStatus': {'status': 'OK'}, 'videoDetails': {'videoId': vid}, 'streamingData': {},
        'captions': {'playerCaptionsTracklistRenderer': {'captionTracks': [
            {'baseUrl': f'/api/timedtext?v={vid}&lang=en&kind=asr&caps=asr', 'name': {'simpleText': 'English (auto-generated)'},
             'vssId': 'a.en', 'languageCode': 'en', 'kind': 'asr'}]}},
    }
    pedidos = []
    def rota(route):
        u = route.request.url
        if '/embed/' in u:
            route.fulfill(status=200, content_type='text/html', body=embed)
        elif '/youtubei/v1/player' in u:
            route.fulfill(status=200, content_type='application/json', body=_json.dumps(resposta))
        elif '/api/timedtext' in u:
            pedidos.append(u)
            route.fulfill(status=200, content_type='application/json', body=_json.dumps({'events': [
                {'tStartMs': 0, 'dDurationMs': 1500, 'segs': [{'utf8': 'hello'}]}]}))
        else:
            route.continue_()
    page.route('**/*', rota)
    page.goto(base + 'tests/fixtures/nao_legenda.txt')  # qualquer página do servidor de teste
    page.evaluate("""() => {
      window.__vistas = [];
      window.addEventListener('message', (e) => window.__vistas.push(e.data));
      localStorage.setItem('yt-player-quality', 'x'); // P43: resolução guardada pelo YouTube do vídeo anterior
      const f = document.createElement('iframe');
      f.src = '/embed/%s';
      document.body.appendChild(f);
      window.__f = f;
    }""" % vid)
    esperar(lambda: page.evaluate("window.__vistas.some((d) => d && d.ldFaixas && d.faixas.length)"), limite=6, msg='gancho listou as faixas')
    faixas = page.evaluate("window.__vistas.filter((d) => d && d.ldFaixas && d.faixas.length).pop()")
    assert faixas['video'] == vid and faixas['fontes'] == ['resposta', 'tracklist'], faixas
    assert faixas['faixas'][0]['kind'] == 'asr' and faixas['faixas'][0]['baseUrl'], faixas
    page.evaluate("window.__f.contentWindow.postMessage({ ldBaixar: { languageCode: 'en', kind: 'asr', vss_id: 'a.en' } }, '*')")
    esperar(lambda: page.evaluate("window.__vistas.some((d) => d && d.ldLegenda)"), limite=6, msg='legenda baixada direto')
    leg = page.evaluate("window.__vistas.find((d) => d && d.ldLegenda)")
    assert 'fmt=json3' in leg['url'] and 'kind=asr' in leg['url'] and leg['status'] == 200 and 'hello' in leg['texto'], leg
    assert page.evaluate("window.__f.contentWindow.__faixa.kind") == 'asr'  # pediu antes ao próprio player
    esperar(lambda: page.evaluate("window.__vistas.some((d) => d && d.ldBaixou && d.ok)"), limite=3, msg='aviso de download')
    # áudio original: informado à página e o player volta para ele
    audio = page.evaluate("window.__vistas.filter((d) => d && d.ldFaixas).pop().audio")
    assert audio and audio['original'] == 'en' and audio['fonte'] == 'player', audio
    assert page.evaluate("window.__f.contentWindow.__trocouAudio") == 'en.4'
    # player limpo: sem compartilhar, logotipo e ícone de pausa; o Pular anúncio continua
    vis = lambda sel: page.evaluate("(s) => { const e = window.__f.contentDocument.querySelector(s); return getComputedStyle(e).display !== 'none'; }", sel)
    assert not vis('.ytp-share-button') and not vis('.ytp-youtube-button') and not vis('.ytp-bezel')
    assert vis('.ytp-skip-ad-button')
    assert vis('.ytp-large-play-button')  # antes de tocar, o botão grande fica
    page.evaluate("window.__f.contentDocument.getElementById('v').dispatchEvent(new Event('playing'))")
    assert not vis('.ytp-large-play-button')
    # velocidade exata (gancho v5): 0,85× direto no vídeo, e volta se o YouTube trocar (menos no anúncio)
    assert faixas.get('velFina') is True and faixas['versao'] >= 5, faixas
    # formato da imagem (gancho v8, P35): 0 sem medida e no anúncio; largura ÷ altura com o vídeo carregado
    ultimo_prop = lambda: page.evaluate("window.__vistas.filter((d) => d && d.ldFaixas).pop().prop")
    assert ultimo_prop() == 0
    page.evaluate("""() => { const v = window.__f.contentDocument.getElementById('v');
      Object.defineProperty(v, 'videoWidth', { value: 1920 }); Object.defineProperty(v, 'videoHeight', { value: 960 }); }""")
    esperar(lambda: ultimo_prop() == 2, limite=3, msg='formato 2:1 avisado')
    page.evaluate("window.__f.contentDocument.getElementById('movie_player').classList.add('ad-showing')")
    esperar(lambda: ultimo_prop() == 0, limite=3, msg='no anúncio não vale')
    page.evaluate("window.__f.contentDocument.getElementById('movie_player').classList.remove('ad-showing')")
    # qualidade da imagem (gancho v9, P43): a melhor que a conta pode usar, uma vez só; a lista vai para a página
    quais = lambda: page.evaluate("window.__f.contentWindow.__quais")
    qual = lambda: page.evaluate("window.__vistas.filter((d) => d && d.ldQualidade).pop()")
    classe = lambda f: page.evaluate("(f) => window.__f.contentDocument.getElementById('movie_player').classList[f]('ad-showing')", f)
    pedir = lambda q: page.evaluate("(q) => window.__f.contentWindow.postMessage({ ldQualidadePedida: q }, '*')", q)
    assert page.evaluate("window.__vistas.find((d) => d && d.ldQualidade).lista.length") == 0  # avisa já ao nascer
    assert quais() == [['hd1080', 'hd1080', '']], quais()
    assert page.evaluate("localStorage.getItem('yt-player-quality')") is None
    assert qual() == {'ldQualidade': True, 'video': vid, 'pedida': 'melhor', 'atual': '1080p60', 'lista': [
        {'id': 'hd1080', 'nome': '1080p60'}, {'id': 'hd720', 'nome': '720p60'}, {'id': 'medium', 'nome': '360p'}]}, qual()
    pedir('hd720')
    esperar(lambda: qual()['pedida'] == 'hd720' and qual()['atual'] == '720p60', limite=3, msg='720p')
    pedir('large')  # este vídeo não tem 480p: a melhor abaixo
    esperar(lambda: quais()[-1][0] == 'medium', limite=3, msg='sem 480p, vai para 360p')
    pedir('auto')
    esperar(lambda: quais()[-1][0] == 'auto' and qual()['atual'] == '360p', limite=3, msg='automático')
    classe('add')  # no anúncio, nada é pedido; depois dele, vale a escolha
    n = len(quais())
    pedir('melhor')
    time.sleep(0.6)
    assert len(quais()) == n, 'durante o anúncio o gancho não mexe na qualidade'
    classe('remove')
    esperar(lambda: quais()[-1][0] == 'hd1080', limite=3, msg='a melhor, depois do anúncio')
    page.evaluate("window.__f.contentWindow.__pref = 'medium'")  # o YouTube trocou sozinho
    esperar(lambda: page.evaluate("window.__f.contentWindow.__pref") == 'hd1080', limite=3, msg='qualidade reposta')
    # YouTube insistindo em outra: para depois de algumas vezes, em vez de recarregar o vídeo sem parar
    page.evaluate("window.__f.contentDocument.getElementById('movie_player').getPreferredQuality = () => 'medium'")
    time.sleep(2.6)
    n = len(quais())
    time.sleep(1.2)
    assert len(quais()) == n, 'o gancho insistiu sem limite'
    taxa = lambda: page.evaluate("window.__f.contentDocument.getElementById('v').playbackRate")
    page.evaluate("window.__f.contentWindow.postMessage({ ldVelocidade: 0.85 }, '*')")
    esperar(lambda: abs(taxa() - 0.85) < 1e-6, limite=3, msg='velocidade 0,85 no vídeo')
    esperar(lambda: page.evaluate("window.__vistas.some((d) => d && d.ldVel && Math.abs(d.v - 0.85) < 1e-6)"), limite=3, msg='aviso da velocidade')
    page.evaluate("window.__f.contentDocument.getElementById('v').playbackRate = 1")  # o YouTube trocou sozinho
    esperar(lambda: abs(taxa() - 0.85) < 1e-6, limite=3, msg='velocidade reaplicada')
    page.evaluate("""() => { const d = window.__f.contentDocument; d.getElementById('movie_player').classList.add('ad-showing');
      d.getElementById('v').playbackRate = 1; }""")
    time.sleep(1.0)
    assert abs(taxa() - 1) < 1e-6, 'durante o anúncio o gancho não força a velocidade'
    page.evaluate("window.__f.contentDocument.getElementById('movie_player').classList.remove('ad-showing')")
    esperar(lambda: abs(taxa() - 0.85) < 1e-6, limite=3, msg='velocidade volta depois do anúncio')
    ctx.close()


@caso('13. App Android: busca no YouTube com filtros e vídeo tocado lá abre aqui')
def t_busca(browser, base):
    # fora do app: o cartão de busca não aparece
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    page = ctx.new_page()
    page.goto(base + '?mock=1')
    expect(page.locator('#area-busca')).to_be_hidden()
    ctx.close()
    # app antigo (sem ?apk=3): pede para atualizar
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    page = ctx.new_page()
    page.goto(base + '?mock=1&app=android')
    expect(page.locator('#area-busca')).to_be_visible()
    expect(page.locator('#busca-atualizar')).to_be_visible()
    expect(page.locator('#form-busca')).to_be_hidden()
    ctx.close()
    # app novo, com a ponte LDNativo simulada
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android&apk=3')
    expect(page.locator('#form-busca')).to_be_visible()
    expect(page.locator('#busca-atualizar')).to_be_hidden()
    # a busca fica acima do campo de link
    y_busca = page.locator('#campo-busca').bounding_box()['y']
    y_link = page.locator('#campo-link').bounding_box()['y']
    assert y_busca < y_link, (y_busca, y_link)
    page.click('#filtros-busca summary')
    page.select_option('[data-filtro="duracao"]', '2')
    page.check('[data-filtro="legendas"]')
    expect(page.locator('#resumo-filtros')).to_contain_text('Mais de 20 min')
    os.makedirs(CAPTURAS, exist_ok=True)
    page.screenshot(path=os.path.join(CAPTURAS, 'android-busca.png'))
    page.fill('#campo-busca', 'english podcast')
    page.keyboard.press('Enter')
    msgs = page.evaluate('window.__msgs')
    assert msgs == [{'acao': 'youtube', 'url': 'https://m.youtube.com/results?search_query=english%20podcast&sp=EgYQARgCKAE%3D'}], msgs
    page.click('#btn-youtube-inicio')
    assert page.evaluate('window.__msgs[1].url') == 'https://m.youtube.com/'
    # filtros ficam guardados
    page.reload()
    expect(page.locator('[data-filtro="duracao"]')).to_have_value('2')
    # o app Android avisa que um vídeo foi tocado no YouTube: abre aqui e pergunta o idioma
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=FFFFFFFFFFF&pp=abc')")
    expect(page.locator('#tela-assistir')).to_be_visible()
    expect(page.locator('#tela-idioma')).to_be_visible()
    page.click('#idioma-ok')
    esperar(lambda: page.evaluate('window.__ld.S.registro?.estudo?.falas?.length || 0') == 40, msg='legenda aplicada')
    assert 'falas' not in (page.locator('#toast').text_content() or '')  # sem aviso da quantidade de falas
    assert page.evaluate('window.__ld.S.registro.id') == 'FFFFFFFFFFF'
    assert not erros, erros
    ctx.close()


@caso('17. Ajustes de 22/11 (2): explicação dos gestos, entrada suave, pausa mantida, Ajustes pausa, histórico')
def t_ajustes_22_11(browser, base, en, pt):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    # Vídeo aberto pelos arquivos: a explicação aparece antes de tocar
    page.goto(base + '?mock=1&gestos=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    page.click('#btn-tocar-grande')
    expect(page.locator('#tela-gestos')).to_be_visible()
    assert estado(page) != 1  # o vídeo espera a explicação
    expect(page.locator('#gestos-titulo')).to_have_text('Como avançar e retroceder o vídeo')
    expect(page.locator('#gestos-acao-direita')).to_have_text('retrocede o vídeo')
    expect(page.locator('#gestos-acao-esquerda')).to_have_text('avança o vídeo')
    expect(page.locator('#gestos-nao-mostrar')).not_to_be_checked()
    # 1º deslize (da esquerda para a direita): ícone de retroceder; o de avançar não aparece nele
    assert page.locator('.demo-icone-1 svg.ic-retroceder').is_visible()
    assert not page.locator('.demo-icone-1 svg.ic-avancar').is_visible()
    page.wait_for_timeout(1250)  # ícone de retroceder no meio do vídeo (logo depois do 1º deslize)
    os.makedirs(CAPTURAS, exist_ok=True)
    page.screenshot(path=os.path.join(CAPTURAS, 'gestos-explicacao.png'))
    page.click('#gestos-ok')
    expect(page.locator('#tela-gestos')).to_be_hidden()
    esperar(lambda: estado(page) == 1, msg='tocando depois de Concluir')
    assert page.evaluate("document.querySelector('#area-video').classList.contains('entrada-suave')")
    assert page.evaluate('window.__ld.S.ajustes.gestosExplicados') is False  # não marcou: mostra de novo
    # Pausado + arrastar: continua pausado (só o play volta a tocar)
    esperar(lambda: page.evaluate("getComputedStyle(document.querySelector('#camada-gestos')).pointerEvents") == 'auto', msg='gestos ativos')
    esperar(lambda: exibida(page) >= 1, msg='na fala 2', limite=10)
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausou')
    i0 = exibida(page)
    arrastar(page, '#camada-gestos', -150)
    esperar(lambda: exibida(page) == i0 + 1, msg='avançou pausado')
    time.sleep(0.8)
    assert estado(page) == 2, 'voltou a tocar sozinho depois do arraste'
    arrastar(page, '#caixa-legenda', 150)
    esperar(lambda: exibida(page) == i0, msg='voltou pausado')
    time.sleep(0.8)
    assert estado(page) == 2, 'voltou a tocar sozinho'
    page.keyboard.press('r')  # repetir também não toca
    time.sleep(0.5)
    assert estado(page) == 2
    # Tocando + arrastar: continua tocando
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando de novo')
    arrastar(page, '#camada-gestos', -150)
    time.sleep(0.6)
    assert estado(page) == 1
    # Abrir os Ajustes pausa na hora; velocidades lentas só até 0,60×
    page.click('#btn-ajustes')
    esperar(lambda: estado(page) == 2, msg='Ajustes pausou')
    chips = vel_lista(page)
    assert all(not c.startswith(('0,25', '0,5×', '0,50', '0,55')) for c in chips), chips
    # "Ver como avançar e retroceder o vídeo" nos Ajustes; marcar "não mostrar mais"
    expect(page.locator('#btn-ver-gestos')).to_have_text('Ver como avançar e retroceder o vídeo')
    # Dicas (23/11): o botão fica logo abaixo da dica de deslizar; sem as dicas da pausa e do idioma do app
    dicas = page.evaluate('''() => { const b = document.querySelector('#btn-ver-gestos');
      const antes = b.previousElementSibling; return { grupo: b.closest('.grupo').querySelector('h3').textContent,
      antes: antes && antes.textContent, texto: b.closest('.grupo').textContent }; }''')
    assert dicas['grupo'] == 'Dicas', dicas['grupo']
    assert dicas['antes'].strip().startswith('Deslizar para a esquerda'), dicas['antes']
    assert 'Com o vídeo pausado' not in dicas['texto']
    assert 'O app aparece no idioma do seu celular' not in dicas['texto']
    assert 'o dedo no vídeo: repete a fala' not in dicas['texto'] and '2×' in dicas['texto']
    page.click('#btn-ver-gestos')
    expect(page.locator('#tela-gestos')).to_be_visible()
    page.check('#gestos-nao-mostrar')
    page.click('#gestos-ok')
    assert page.evaluate('window.__ld.S.ajustes.gestosExplicados') is True
    assert estado(page) == 2  # fechar a explicação não faz tocar
    ctx.close()

    # App Android 10, vídeo novo: Começar → explicação → vídeo com entrada suave; histórico avisado ao app
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&gestos=1&app=android&apk=10&mockSoAsr=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HISTORICO00')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.click('#idioma-ok')
    expect(page.locator('#tela-gestos')).to_be_visible(timeout=8000)
    expect(page.locator('#tela-carregando')).to_be_hidden()
    assert estado(page) != 1
    assert not any(m.get('acao') == 'historico' for m in page.evaluate('window.__msgs'))
    page.click('#gestos-ok')
    esperar(lambda: estado(page) == 1, msg='tocando')
    hist = lambda: [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'historico']
    esperar(lambda: any(m['evento'] == 'inicio' and m['video'] == 'HISTORICO00' for m in hist()), msg='histórico: início')
    assert len([m for m in hist() if m['evento'] == 'inicio']) == 1, hist()
    page.click('#btn-play')
    esperar(lambda: any(m['evento'] == 'progresso' for m in hist()), msg='histórico: progresso ao pausar')
    page.evaluate("window.ldHistorico('início registrado: HTTP 204')")
    assert 'início registrado' in page.evaluate('window.__ld.textoDiagnostico()')
    # voltar do celular na explicação (vídeo novo) sai do vídeo
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HISTORICO01')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.click('#idioma-ok')
    expect(page.locator('#tela-gestos')).to_be_visible(timeout=8000)
    assert page.evaluate('window.ldVoltar()') == 'ok'
    expect(page.locator('#tela-gestos')).to_be_hidden()
    expect(page.locator('#tela-assistir')).to_be_hidden()

    # Vídeo já salvo tocado no histórico: a explicação aparece na hora (vídeo escuro por trás, sem o botão
    # de tocar); ao Concluir, entrada suave e o vídeo toca sozinho.
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HISTORICO00')")
    expect(page.locator('#tela-gestos')).to_be_visible(timeout=6000)
    expect(page.locator('#tela-idioma')).to_be_hidden()
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    assert page.evaluate("document.querySelector('#area-video').classList.contains('antes-da-entrada')")
    time.sleep(0.8)
    assert estado(page) != 1  # espera a explicação
    page.click('#gestos-ok')
    esperar(lambda: estado(page) == 1, msg='vídeo salvo tocando sozinho depois de Concluir')
    assert page.evaluate("document.querySelector('#area-video').classList.contains('entrada-suave')")
    assert not page.evaluate("document.querySelector('#area-video').classList.contains('antes-da-entrada')")
    # Com "não mostrar mais": entrada suave já no toque e o vídeo começa sozinho
    page.evaluate("window.__ld.S.ajustes.gestosExplicados = true")
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HISTORICO00')")
    esperar(lambda: page.evaluate("document.querySelector('#area-video').classList.contains('entrada-suave')"), msg='entrada suave no toque')
    expect(page.locator('#tela-gestos')).to_be_hidden()
    expect(page.locator('#btn-tocar-grande')).to_be_hidden()
    esperar(lambda: estado(page) == 1, msg='vídeo salvo tocando sozinho')
    assert not erros, erros
    ctx.close()


@caso('18. Ajustes de 22/11 (1 e 2): permissão de notificações e erros explicados no download')
def t_permissao_erros(browser, base):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    pasta_modelo = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'modelo')
    falhar = {'n': 0}
    locais = {}

    def local(route):
        n = route.request.url.split('__ld_modelo/')[1].split('?')[0]
        if falhar['n'] > 0:  # a leitura do arquivo do app falha (como o "Cache.put ... network error")
            falhar['n'] -= 1
            route.abort('failed')
            return
        url = locais.get(n)
        if url.endswith('.wasm'):
            caminho = os.path.join(RAIZ, 'vendor', 'ort', 'ort-wasm-simd-threaded.wasm')
        else:
            caminho = os.path.join(pasta_modelo, 'falso.onnx' if url.endswith('.onnx') else 'falso.spmodel')
        with open(caminho, 'rb') as f:
            route.fulfill(status=200, body=f.read(), headers={'Content-Type': 'application/octet-stream'})
    page.route('**/__ld_modelo/**', local)
    page.goto(base + '?mock=1&app=android&apk=10&mockSoAsr=1&mockPalavras=1')
    page.evaluate("window.ldModelosEstado(JSON.stringify({ estado: 'nada' }))")
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=PERMISSAO00')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.evaluate(f"""(() => {{ const p = window.__ld.PACOTES.en;
      p.bytesModelo = {os.path.getsize(os.path.join(pasta_modelo, 'falso.onnx'))};
      p.bytesSp = {os.path.getsize(os.path.join(pasta_modelo, 'falso.spmodel'))}; }})()""")
    cartao = page.locator('#cartao-pontuacao')
    pedidos = lambda: [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'baixarModelos']
    cartao.locator('.pm-baixar').click()
    esperar(lambda: len(pedidos()) == 1, msg='pediu o download')
    # o app pergunta a permissão
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'en', estado: 'pedindoPermissao', bloqueado: false }))")
    expect(cartao.locator('.pm-texto')).to_contain_text('Permitir')
    expect(cartao.locator('.pm-baixar')).to_be_hidden()
    # negou: explica e oferece tentar de novo (o app pergunta de novo)
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'en', estado: 'semPermissao', bloqueado: false }))")
    expect(cartao).to_have_attribute('data-estado', 'erro')
    expect(cartao.locator('.pm-estado')).to_have_text('Falta permissão')
    expect(cartao.locator('.pm-texto')).to_contain_text('notificações')
    expect(cartao.locator('.pm-baixar')).to_have_text('Tentar de novo')
    page.screenshot(path=os.path.join(CAPTURAS, 'android-permissao-negada.png'))
    cartao.locator('.pm-baixar').click()
    esperar(lambda: len(pedidos()) == 2, msg='pediu de novo')
    # negou de vez: o Android não pergunta mais → abrir configurações
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'en', estado: 'semPermissao', bloqueado: true }))")
    expect(cartao.locator('.pm-baixar')).to_have_text('Abrir configurações')
    expect(cartao.locator('.pm-texto')).to_contain_text('configurações')
    page.screenshot(path=os.path.join(CAPTURAS, 'android-permissao-bloqueada.png'))
    cartao.locator('.pm-baixar').click()
    esperar(lambda: len(pedidos()) == 3, msg='pediu de novo (o app abre as configurações)')
    # permitiu: baixando
    pedido = pedidos()[-1]
    total = sum(a['bytes'] for a in pedido['arquivos'])
    page.evaluate(f"window.ldModelosEstado(JSON.stringify({{ id: 'en', estado: 'baixando', feitos: 0, total: {total} }}))")
    expect(cartao).to_have_attribute('data-estado', 'baixando')
    # erro técnico do app (em inglês, com detalhe): a tela mostra a explicação, o detalhe vai ao diagnóstico
    page.evaluate("window.ldModelosEstado(JSON.stringify({ id: 'en', estado: 'erro', erro: 'unexpected end of stream on https://huggingface.co/...', detalhe: 'IOException: unexpected end of stream' }))")
    expect(cartao.locator('.pm-texto')).not_to_contain_text('unexpected')
    expect(cartao.locator('.pm-texto')).to_contain_text('Tentar de novo')
    assert 'unexpected end of stream' in page.evaluate('window.__ld.textoDiagnostico()')
    # o app terminou, mas guardar falha as 3 vezes: mensagem clara; "Tentar de novo" guarda sem baixar outra vez
    arquivos = []
    for i, a in enumerate(pedido['arquivos']):
        locais[str(i)] = a['url']
        arquivos.append({'url': a['url'], 'bytes': a['bytes'], 'local': f'{base}__ld_modelo/{i}'})
    falhar['n'] = 3
    page.evaluate("(e) => window.ldModelosEstado(JSON.stringify(e))",
                  {'id': 'en', 'estado': 'pronto', 'feitos': total, 'total': total, 'arquivos': arquivos})
    expect(cartao).to_have_attribute('data-estado', 'erro', timeout=20000)
    texto = cartao.locator('.pm-texto').inner_text()
    assert 'não precisa baixar outra vez' in texto and 'Cache' not in texto and 'Failed' not in texto, texto
    expect(cartao.locator('.pm-baixar')).to_have_text('Tentar de novo')
    page.screenshot(path=os.path.join(CAPTURAS, 'android-guardar-falhou.png'))
    assert not any(m.get('acao') == 'apagarModelos' for m in page.evaluate('window.__msgs'))  # guardou os arquivos
    n = len(pedidos())
    falhar['n'] = 1  # 1 falha: a nova tentativa interna (caminho direto) resolve
    cartao.locator('.pm-baixar').click()
    expect(cartao).to_have_attribute('data-estado', 'pronto', timeout=20000)
    assert len(pedidos()) == n  # não pediu outro download
    esperar(lambda: any(m.get('acao') == 'apagarModelos' for m in page.evaluate('window.__msgs')), msg='apagou a cópia do app')
    assert not erros, erros
    ctx.close()


@caso('19. Ajustes de 22/11 (3): demonstração com 3 falas, aviso de reconexão, histórico preparado ao abrir')
def t_ajustes_22_11_3(browser, base, en, pt):
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1&gestos=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    page.click('#btn-tocar-grande')
    expect(page.locator('#tela-gestos')).to_be_visible()
    # Demonstração: 3 falas em inglês no estilo lista, sem o ícone de play e sem o aviso da pausa
    assert page.locator('.demo-play').count() == 0
    assert page.locator('.demo-linha').count() == 5
    assert 'Com o vídeo pausado' not in page.inner_text('#tela-gestos')
    trilha_y = lambda: page.evaluate("new DOMMatrix(getComputedStyle(document.querySelector('.demo-trilha')).transform).m42")
    y0 = trilha_y()
    time.sleep(1.2)  # depois do 1º deslize rápido (da esquerda para a direita): retrocede, a lista desce
    assert trilha_y() > y0 + 30, (y0, trilha_y())
    page.click('#gestos-ok')
    esperar(lambda: estado(page) == 1, msg='tocando')
    # Sem internet com o vídeo ainda andando (o que já foi baixado): sem aviso
    page.evaluate("window.ldRede('0')")
    time.sleep(0.8)
    assert page.locator('#aviso-rede').is_hidden()
    # Sem internet e o vídeo parado: aviso animado; a internet volta: o aviso some
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausou')
    expect(page.locator('#aviso-rede')).to_be_visible(timeout=4000)
    expect(page.locator('#aviso-rede-titulo')).to_have_text('Sem Internet. Tentando reconectar…')
    page.evaluate("window.ldRede('1')")
    expect(page.locator('#aviso-rede')).to_be_hidden(timeout=4000)
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando de novo')
    time.sleep(1.2)  # a volta da internet já pede o trecho de novo (0,8 s depois): conta só os pedidos seguintes
    # Internet fraca: o vídeo "tocando" e o tempo parado (carregando) → aviso e novo pedido do trecho
    pedidos = lambda: page.evaluate('window.__ld.textoDiagnostico()').count('pedindo o trecho de novo')
    n0 = pedidos()
    page.evaluate("""() => { const p = window.__ld.S.player; window.__tParado = p.tempo();
      p.__estadoOriginal = p.estado; p.estado = () => 3; p.__tempoOriginal = p.tempo; p.tempo = () => window.__tParado;
      window.__irPara = 0; const ir = p.irPara.bind(p); p.irPara = (x, b) => { window.__irPara++; return ir(x, b); }; }""")
    # P04: antes do aviso, o anel de carregando sobre o vídeo; com o aviso, só o aviso
    expect(page.locator('#video-carregando')).to_be_visible(timeout=1500)
    expect(page.locator('#aviso-rede')).to_be_visible(timeout=5000)
    expect(page.locator('#aviso-rede-titulo')).to_have_text('Internet fraca. Tentando reconectar…')
    expect(page.locator('#video-carregando')).to_be_hidden(timeout=1000)
    esperar(lambda: pedidos() > n0, limite=14, msg='pediu o trecho de novo')
    assert page.evaluate('window.__irPara') >= 1
    page.evaluate("() => { const p = window.__ld.S.player; p.estado = p.__estadoOriginal; p.tempo = p.__tempoOriginal; }")
    expect(page.locator('#aviso-rede')).to_be_hidden(timeout=5000)
    assert page.locator('#video-carregando').is_hidden()
    # 23/11: sair do app e voltar não mostra o aviso falso. O "parado desde" de antes de sair não conta, e o
    # app Android (versão 14) é chamado para conferir a internet de novo.
    page.evaluate('''() => { window.__ld.S.rede.travadoDesde = performance.now() - 60000;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange')); }''')
    assert page.evaluate('window.__ld.S.rede.travadoDesde') == 0
    # o player retomando devagar (carregando, tempo parado) dentro da carência: sem aviso
    page.evaluate('''() => { const p = window.__ld.S.player; window.__tParado = p.tempo();
      p.__estadoOriginal = p.estado; p.estado = () => 3; p.__tempoOriginal = p.tempo; p.tempo = () => window.__tParado; }''')
    time.sleep(3.0)
    assert page.locator('#aviso-rede').is_hidden(), 'aviso de reconectar logo depois de voltar ao app'
    page.evaluate("() => { const p = window.__ld.S.player; p.estado = p.__estadoOriginal; p.tempo = p.__tempoOriginal; }")
    # P04: abertura com a internet ruim (o vídeo pedido para começar e ainda parado, antes do primeiro play):
    # carregando sobre o vídeo e, passado o limite da abertura (10 s), também o aviso de reconexão
    time.sleep(1.5)  # fim da carência da volta ao app
    page.evaluate('''() => { const S = window.__ld.S; const p = S.player; window.__tParado = p.tempo();
      p.__estadoOriginal = p.estado; p.estado = () => -1; p.__tempoOriginal = p.tempo; p.tempo = () => window.__tParado;
      S.primeiroPlay = false; S.tocandoLogico = false; S.rede.travadoDesde = 0; S.rede.querTocar = false;
      S.rede.abrindoDesde = performance.now() - 8000; }''')
    expect(page.locator('#video-carregando')).to_be_visible(timeout=1500)
    assert page.locator('#aviso-rede').is_hidden(), 'aviso antes do limite da abertura'
    expect(page.locator('#aviso-rede')).to_be_visible(timeout=4000)
    expect(page.locator('#aviso-rede-titulo')).to_have_text('Internet fraca. Tentando reconectar…')
    page.evaluate("() => { const S = window.__ld.S; const p = S.player; p.estado = p.__estadoOriginal; p.tempo = p.__tempoOriginal; S.primeiroPlay = true; S.tocandoLogico = true; }")
    expect(page.locator('#aviso-rede')).to_be_hidden(timeout=5000)
    expect(page.locator('#video-carregando')).to_be_hidden(timeout=2000)
    assert page.evaluate('window.__ld.S.rede.abrindoDesde') == 0
    ctx.close()

    # App Android 11: ao abrir o vídeo, o app já prepara o registro no histórico
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&app=android&apk=11&mockSoAsr=1')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=HISTORICO02')")
    hist = lambda: [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'historico']
    esperar(lambda: any(m['evento'] == 'preparar' and m['video'] == 'HISTORICO02' for m in hist()), msg='histórico: preparar')
    ctx.close()
    assert not erros, erros


@caso('10. Capturas de tela nos quatro tamanhos')
def t_capturas(browser, url, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    tamanhos = [(384, 854, 'celular-em-pe-384'), (412, 915, 'celular-em-pe-412'),
                (915, 412, 'celular-deitado-915'), (1366, 768, 'notebook-1366')]
    for w, h, nome in tamanhos:
        ctx = browser.new_context(locale='pt-BR', viewport={'width': w, 'height': h}, device_scale_factor=1,
                                  has_touch=w < 1000, is_mobile=False)
        page = ctx.new_page()
        page.goto(url)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-biblioteca-vazia.png'))
        page.fill('#campo-link', f'https://youtu.be/{ID}')
        page.set_input_files('#arq-estudo', [en, pt])
        page.click('#btn-abrir')
        page.click('#btn-tocar-grande')
        esperar(lambda: estado(page) == 1, msg='tocando')
        page.evaluate('window.__ld.S.player.irPara(22.6)')
        time.sleep(0.6)
        page.evaluate('window.__ld.S.player.pausar()')
        time.sleep(0.3)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-assistir.png'))
        page.click('#btn-traducao')
        time.sleep(0.2)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-menu-traducao.png'))
        page.click('#menu-traducao [data-modo="desligada"]')
        time.sleep(0.2)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-so-original.png'))
        page.click('#btn-traducao')
        page.click('#menu-traducao [data-modo="sempre"]')
        if nome != 'celular-deitado-915':
            expect(page.locator('#btn-modo-legenda')).to_have_attribute('aria-pressed', 'true')  # lista é o padrão
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-lista.png'))
            page.click('#btn-ab')  # tela de escolha do trecho, pelo fluxo real
            time.sleep(0.3)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-ab-escolher-a.png'))
            i = page.evaluate('window.__ld.S.exibida')
            page.locator(f'#ab-lista .ab-fala[data-i="{i}"]').click()
            time.sleep(0.2)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-ab-escolher-b.png'))
            page.locator(f'#ab-lista .ab-fala[data-i="{i + 1}"]').click()
            time.sleep(0.3)
            page.evaluate('window.__ld.S.player.pausar()')
            time.sleep(0.3)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-lista-ab-ativo.png'))
            page.click('#btn-ab')
            page.click('#btn-modo-legenda')
            time.sleep(0.3)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-uma-fala.png'))
        if w < 900:
            page.click('#btn-ajustes')
            time.sleep(0.3)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-ajustes.png'))
            page.click('#btn-fechar-ajustes')
        if nome != 'celular-deitado-915':  # deitado: a caixa de legenda fica escondida
            page.locator('#caixa-l1 .palavra').first.click()
            time.sleep(0.2)
            page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-cartao.png'))
        page.go_back()
        time.sleep(0.3)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-biblioteca.png'))
        ctx.close()


@caso('20. Ajustes de 22/11 (4): toque no vídeo avisa o app sem o YouTube navegar; abas sem a animação antiga (v15); 1 s entre as janelas')
def t_ajustes_22_11_4(browser, base):
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'app', 'src', 'main', 'assets', 'youtube.js')
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__yt = []; window.LDYoutube = { postMessage: (m) => window.__yt.push(m) };")
    ctx.add_init_script(path=script)
    page = ctx.new_page()
    page.goto(base + 'tests/fixtures/nao_legenda.txt')
    page.evaluate("""() => {
      window.__navegou = 0;
      document.body.innerHTML = `
        <ytm-browse><a id="v1" href="https://m.youtube.com/watch?v=abcdefghijk"><span id="miniatura">Vídeo</span></a>
          <a id="v2" href="https://m.youtube.com/watch?v=zzzzzzzzzzz"><button id="menu">⋮</button></a>
          <a id="canal" href="https://m.youtube.com/@canal">Canal</a>
          <a id="local" href="/watch?v=localocalxx">Fora do YouTube</a></ytm-browse>`;
      // o "YouTube" abriria a página do vídeo no clique (fase de bolha)
      document.addEventListener('click', (e) => { if (e.target.closest('a')) { window.__navegou++; e.preventDefault(); } });
    }""")
    page.click('#miniatura')
    assert page.evaluate('window.__yt') == ['https://m.youtube.com/watch?v=abcdefghijk'], page.evaluate('window.__yt')
    assert page.evaluate('window.__navegou') == 0  # o YouTube não chegou a abrir o vídeo
    page.click('#menu')  # botão dentro do cartão: continua com o YouTube
    page.click('#canal')  # link que não é vídeo: continua com o YouTube
    page.click('#local')  # endereço fora do YouTube: não conta como vídeo
    assert len(page.evaluate('window.__yt')) == 1
    assert page.evaluate('window.__navegou') == 3
    # Abas: a animação antiga (v14, piscava) não volta, e trocar de endereço sem tocar numa aba não anima.
    # A animação da versão 16 (toque na aba, igual ao app oficial) é testada em tests/youtube_aba_test.py.
    page.evaluate("history.replaceState(null, '', '/')")
    for caminho in ['/feed/you', '/', '/feed/history']:
        page.evaluate(f"history.pushState(null, '', '{caminho}')")
        for _ in range(4):
            time.sleep(0.1)
            assert page.evaluate("getComputedStyle(document.querySelector('ytm-browse')).opacity") == '1', caminho
            assert not page.evaluate("document.documentElement.classList.contains('ld-saindo') || document.documentElement.classList.contains('ld-entrando') || document.documentElement.classList.contains('ld-aba')")
    ctx.close()

    # App Android, vídeo novo: a explicação dos gestos só aparece 1 s depois de a janela do idioma sair
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    falso_tradutor(page)
    page.goto(base + '?mock=1&gestos=1&app=android&apk=14&mockSoAsr=1')
    page.evaluate("window.__msgs.length = 0")
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=PAUSAJANELA')")
    # 23/11: vindo do YouTube, a página troca de tela na hora e avisa o app (que só então faz a animação)
    esperar(lambda: any(m.get('acao') == 'telaPronta' for m in page.evaluate('window.__msgs')), msg='telaPronta')
    assert page.locator('#tela-assistir').is_visible()
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    page.click('#idioma-ok')
    t0 = time.time()
    expect(page.locator('#tela-gestos')).to_be_visible(timeout=8000)
    passou = time.time() - t0
    assert passou >= 1.1, f'a explicação apareceu {passou:.2f} s depois da escolha do idioma'
    expect(page.locator('#tela-carregando')).to_be_hidden()
    page.click('#gestos-ok')
    esperar(lambda: estado(page) == 1, msg='tocando')
    assert not erros, erros
    ctx.close()


def criar_wav_teste(caminho, segundos=90, taxa=8000):
    """Áudio de teste (tom baixo) no lugar do áudio tratado pelo app: o Chrome toca WAV."""
    import math
    import struct
    import wave
    n = segundos * taxa
    quadros = b''.join(struct.pack('<h', int(800 * math.sin(2 * math.pi * 440 * i / taxa))) for i in range(n))
    with wave.open(caminho, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(taxa)
        w.writeframes(quadros)


@caso('21. Voz mais clara (APK 24): Ajustes, pedidos ao app, áudio tratado junto com o vídeo, anúncio, selo e apagar')
def t_voz(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    criar_wav_teste(os.path.join(CAPTURAS, 'voz-teste.wav'))
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    # Um vídeo salvo (pelo site, com arquivos de legenda)
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    # Agora como app Android 24
    page.goto(base + '?mock=1&app=android&apk=24&mockVozArquivo=/tests/capturas/voz-teste.wav')
    msgs = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]
    esperar(lambda: msgs('vozEstado'), msg='pediu o estado da voz ao app')
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-assistir')).to_be_visible()
    esperar(lambda: estado(page) == 1, msg='vídeo tocando')

    def estado_app(**kw):
        page.evaluate('(e) => window.ldVozEstado(JSON.stringify(e))', {
            'modelo': kw.get('modelo', {'estado': 'ausente'}), 'videos': kw.get('videos', {}), 'fila': [],
            'usado': kw.get('usado', 0), 'livre': 5_000_000_000, 'segPorSeg': kw.get('segPorSeg', 0)})

    estado_app()
    page.click('#btn-ajustes')
    expect(page.locator('#grupo-voz')).to_be_visible()
    expect(page.locator('#voz-video .pm-texto')).to_contain_text('Leva mais ou menos o tempo do vídeo')
    expect(page.locator('#voz-tratar')).to_be_visible()
    expect(page.locator('#linha-voz-margem .chip.confirmada')).to_have_text('Médio')
    expect(page.locator('#linha-voz-limpeza .chip.confirmada')).to_have_text('Máxima')
    page.locator('#grupo-voz').screenshot(path=os.path.join(CAPTURAS, 'android-voz-ajustes.png'))
    # Tratar: o modelo ainda não está no celular → pergunta antes de baixar 316 MB
    page.click('#voz-tratar')
    expect(page.locator('#dialogo')).to_be_visible()
    expect(page.locator('#dialogo-texto')).to_contain_text('316 MB')
    page.click('#dialogo-ok')
    esperar(lambda: msgs('vozTratar'), msg='pediu para tratar')
    pedido = msgs('vozTratar')[-1]
    assert pedido['id'] == ID and pedido['margem'] == 12 and pedido['limpeza'] == 100 and not pedido['refazer'], pedido
    # Modelo baixando, vídeo na fila
    estado_app(modelo={'estado': 'baixando', 'feitos': 158_000_000, 'total': 316_446_953},
               videos={ID: {'estado': 'fila', 'titulo': 'Teste', 'progresso': 0}})
    expect(page.locator('#voz-video .pm-texto')).to_have_text('Esperando o download do modelo de voz.')
    expect(page.locator('#voz-modelo .pm-texto')).to_contain_text('Baixando… 158 de 316 MB')
    expect(page.locator('#voz-cancelar')).to_be_visible()
    # Separando
    estado_app(modelo={'estado': 'pronto'}, videos={ID: {'estado': 'separando', 'titulo': 'Teste', 'progresso': 0.456, 'restante': 600}})
    expect(page.locator('#voz-video .pm-texto')).to_have_text('Separando e limpando a voz… 45%, faltam cerca de 10 min')
    expect(page.locator('#voz-video .pm-barra')).to_be_visible()
    expect(page.locator('#dialogo')).to_be_hidden()
    time.sleep(0.3)
    page.locator('#grupo-voz').screenshot(path=os.path.join(CAPTURAS, 'android-voz-tratando.png'))
    # Pronto: aviso, áudio tratado tocando junto com o vídeo, vídeo sem som
    page.click('#btn-fechar-ajustes')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1, msg='tocando de novo')
    pronto = {ID: {'estado': 'pronto', 'titulo': 'Teste', 'progresso': 1, 'margem': 12, 'limpeza': 100, 'limpa': True,
                   'arquivo': 'mix-12-100.m4a', 'bytes': 30_000_000}}
    estado_app(modelo={'estado': 'pronto'}, videos=pronto, usado=30_000_000)
    expect(page.locator('#toast')).to_contain_text('Áudio tratado pronto e ligado.')
    audio = lambda: page.evaluate("""() => { const a = document.querySelector('#audio-voz'); const p = window.__ld.S.player;
      return { src: a ? a.getAttribute('src') || '' : '', pausado: a ? a.paused : true, t: a ? a.currentTime : -1,
               v: p ? p.tempo() : -1, mudo: p ? p.estaMudo() : false }; }""")
    esperar(lambda: audio()['src'].endswith('voz-teste.wav'), msg='áudio tratado carregado')
    esperar(lambda: audio()['mudo'], msg='vídeo sem som')
    esperar(lambda: not audio()['pausado'] and abs(audio()['t'] - audio()['v']) < 0.15, limite=6, msg='áudio junto com o vídeo')
    # Pausar o vídeo pausa o áudio
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2 and audio()['pausado'], msg='pausou o áudio')
    # Pular no vídeo: o áudio vai junto
    page.evaluate('window.__ld.S.player.irPara(40)')
    page.click('#btn-play')
    esperar(lambda: not audio()['pausado'] and abs(audio()['t'] - audio()['v']) < 0.15 and audio()['v'] > 39, limite=6, msg='pulo')
    # Anúncio: o som do vídeo volta e o áudio tratado para; depois do anúncio, volta o tratado
    page.evaluate('window.__ld.S.anuncio.ativo = true')
    esperar(lambda: audio()['pausado'] and not audio()['mudo'], msg='anúncio')
    page.evaluate('window.__ld.S.anuncio.ativo = false')
    esperar(lambda: not audio()['pausado'] and audio()['mudo'], msg='depois do anúncio')
    # Desligar o áudio tratado neste vídeo (fica salvo no vídeo)
    page.click('#btn-ajustes')
    expect(page.locator('#voz-video .pm-estado')).to_have_text('Ligado')
    page.uncheck('#voz-usar')
    esperar(lambda: audio()['src'] == '' and not audio()['mudo'], msg='desligou: som original')
    expect(page.locator('#voz-video .pm-estado')).to_have_text('Desligado')
    page.check('#voz-usar')
    # Quanto abaixar o fundo: vale para todos e refaz a mixagem deste vídeo
    page.click('#linha-voz-margem .chip:has-text("Muito")')
    esperar(lambda: msgs('vozMixar'), msg='pediu a mixagem nova')
    assert msgs('vozMixar')[-1]['margem'] == 16
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).vozMargem") == 16
    expect(page.locator('#voz-espaco')).to_contain_text('Áudios tratados: 1 vídeo, 30 MB')
    # Limpeza da voz: vale para todos e refaz a mixagem deste vídeo (sem separar de novo)
    expect(page.locator('#voz-tratar')).to_be_hidden()
    page.click('#linha-voz-limpeza .chip:has-text("Suave")')
    esperar(lambda: msgs('vozMixar')[-1].get('limpeza') == 12, msg='pediu a mixagem com a limpeza nova')
    assert msgs('vozMixar')[-1]['margem'] == 16
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).vozLimpeza") == 12
    expect(page.locator('#linha-voz-limpeza .chip.confirmada')).to_have_text('Suave')
    page.locator('#grupo-voz').screenshot(path=os.path.join(CAPTURAS, 'android-voz-pronto.png'))
    # Vídeo tratado na versão 24 (sem a voz limpa): oferece tratar de novo, e o pedido refaz a separação
    antigo = {ID: {**pronto[ID], 'limpa': False, 'limpeza': 12, 'margem': 16, 'arquivo': 'mix-16.m4a'}}
    estado_app(modelo={'estado': 'pronto'}, videos=antigo, usado=30_000_000)
    expect(page.locator('#voz-tratar')).to_have_text('Tratar de novo')
    expect(page.locator('#voz-video .pm-texto')).to_contain_text('antes da limpeza de ruído e eco')
    page.click('#voz-tratar')
    esperar(lambda: msgs('vozTratar')[-1].get('refazer') is True, msg='pediu para tratar de novo')
    estado_app(modelo={'estado': 'pronto'}, videos=pronto, usado=30_000_000)
    page.click('#btn-fechar-ajustes')
    esperar(lambda: audio()['mudo'] and audio()['src'].endswith('voz-teste.wav'), msg='ligado de novo')
    # Sair do vídeo: o áudio tratado para; Meus vídeos mostra o selo
    page.evaluate('window.ldMostrarBiblioteca()')
    expect(page.locator('#tela-biblioteca')).to_be_visible()
    time.sleep(0.4)  # o painel de ajustes termina de descer (0,25 s)
    esperar(lambda: audio()['src'] == '', msg='parou o áudio ao sair')
    expect(page.locator(f'#lista-biblioteca [data-id="{ID}"] .selo-voz')).to_have_text('Voz clara')
    estado_app(modelo={'estado': 'pronto'}, videos={ID: {'estado': 'separando', 'progresso': 0.3}})
    expect(page.locator(f'#lista-biblioteca [data-id="{ID}"] .selo-voz')).to_have_text('Tratando 30%')
    page.screenshot(path=os.path.join(CAPTURAS, 'android-voz-meus-videos.png'))
    # Apagar o vídeo apaga o áudio tratado dele
    page.click(f'#lista-biblioteca [data-id="{ID}"] .menu-item .btn-topo')
    page.click('.menu-item-opcoes button:has-text("Apagar")')
    page.click('#dialogo-ok')
    esperar(lambda: msgs('vozApagar'), msg='apagou o áudio tratado junto')
    assert msgs('vozApagar')[-1]['id'] == ID
    assert not erros, erros
    ctx.close()


@caso('22. P29: notificação de mídia (posição, comandos, fora da tela, app antigo) e pausa do Android com o áudio tratado')
def t_midia(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    criar_wav_teste(os.path.join(CAPTURAS, 'voz-teste.wav'))
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    midia = lambda: [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'midia']
    tempo = lambda: page.evaluate('window.__ld.S.player.tempo()')
    mandar = lambda c: page.evaluate('(c) => window.ldMidia(c)', c)

    def abrir(apk, extra=''):
        page.goto(base + f'?mock=1&app=android&apk={apk}{extra}')
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
        expect(page.locator('#tela-assistir')).to_be_visible()
        esperar(lambda: estado(page) == 1, msg='vídeo tocando')
        esperar(lambda: midia(), msg='avisou o app')

    abrir(39)
    m = midia()[-1]
    assert m['estado'] == 'tocando' and m['id'] == ID and m['canal'] == 'Canal de teste' and m['titulo'], m
    assert m['dur'] == 600 and m['vel'] == 1 and m['pos'] >= 0, m
    # Tocando normalmente: nenhum aviso novo (o Android anda a barra sozinho)
    n = len(midia())
    time.sleep(3)
    assert len(midia()) == n, midia()[n:]
    # Arrastar a barra da notificação, −10 s e +10 s
    mandar('ir:200')
    esperar(lambda: len(midia()) > n and abs(midia()[-1]['pos'] - 200) < 1, msg='foi para 200 s e avisou')
    assert abs(tempo() - 200) < 1 and estado(page) == 1
    mandar('pular:10')
    esperar(lambda: abs(midia()[-1]['pos'] - 210) < 1.5, msg='+10 s')
    mandar('pular:-10')
    esperar(lambda: abs(midia()[-1]['pos'] - 200) < 2.5 and tempo() < 204, msg='-10 s')
    # Pausar, pular pausado (continua pausado) e tocar
    mandar('pausar')
    esperar(lambda: midia()[-1]['estado'] == 'pausado', msg='pausou')
    mandar('ir:50')
    esperar(lambda: midia()[-1]['estado'] == 'pausado' and midia()[-1]['pos'] == 50, msg='pulo pausado')
    assert estado(page) == 2
    mandar('tocar')
    esperar(lambda: midia()[-1]['estado'] == 'tocando', msg='voltou a tocar')
    # Pulo feito no app e velocidade também chegam à notificação
    page.evaluate('window.__ld.S.player.irPara(300)')
    esperar(lambda: abs(midia()[-1]['pos'] - 300) < 2, msg='pulo do app')
    page.evaluate('window.__ld.S.player.definirVelocidade(1.5)')
    esperar(lambda: midia()[-1]['vel'] == 1.5, msg='velocidade')
    # Anúncio: a barra para e os pulos não fazem nada
    page.evaluate('window.__ld.S.anuncio.ativo = true')
    esperar(lambda: midia()[-1]['vel'] == 0, msg='barra parada no anúncio')
    antes = tempo()
    mandar('pular:10')
    assert abs(tempo() - antes) < 2
    page.evaluate('window.__ld.S.anuncio.ativo = false')
    esperar(lambda: midia()[-1]['vel'] == 1.5, msg='fim do anúncio')
    # Fora da tela (laço de 1 s): os comandos seguem valendo
    page.evaluate('window.ldAppFora("true")')
    mandar('ir:100')
    esperar(lambda: abs(midia()[-1]['pos'] - 100) < 1, msg='pulo fora da tela')
    page.evaluate('window.__ld.S.player.irPara(400)')
    esperar(lambda: abs(midia()[-1]['pos'] - 400) < 4, msg='laço de 1 s avisa o pulo')
    page.evaluate('window.ldAppFora("false")')
    # Comando sem sentido: nada
    antes = len(midia())
    mandar('ir:abc')
    mandar('fechar')
    assert len(midia()) == antes
    page.evaluate('window.ldVoltar && window.ldVoltar()')
    esperar(lambda: midia()[-1]['estado'] == 'fechado', msg='fechou o vídeo')

    # App 38 (sem a posição): só estado e título, como antes
    abrir(38)
    assert set(midia()[-1]) == {'acao', 'estado', 'titulo'}, midia()[-1]
    n = len(midia())
    page.evaluate('window.__ld.S.player.irPara(300)')
    time.sleep(1)
    assert len(midia()) == n, midia()[n:]

    # Áudio tratado: o Android pausa o áudio (ligação) → o vídeo pausa e não insiste; devolve → volta a tocar
    abrir(39, '&mockVozArquivo=/tests/capturas/voz-teste.wav')
    page.evaluate('(e) => window.ldVozEstado(JSON.stringify(e))', {
        'modelo': {'estado': 'pronto'}, 'fila': [], 'usado': 1, 'livre': 5_000_000_000, 'segPorSeg': 0,
        'videos': {ID: {'estado': 'pronto', 'titulo': 'Teste', 'progresso': 1, 'margem': 12, 'limpeza': 100, 'limpa': True,
                        'arquivo': 'mix-12-100.m4a', 'bytes': 30_000_000}}})
    mandar('ir:5')
    tocando = lambda: page.evaluate("() => { const a = document.querySelector('#audio-voz'); return !!a && !a.paused; }")
    esperar(tocando, msg='áudio tratado tocando')
    time.sleep(1.2)
    assert tocando() and estado(page) == 1
    for fora in ('false', 'true'):
        page.evaluate(f'window.ldAppFora("{fora}")')
        page.evaluate("document.querySelector('#audio-voz').pause()")  # como a WebView faz numa ligação
        esperar(lambda: estado(page) == 2, msg='o vídeo pausou junto')
        time.sleep(2.5)
        assert not tocando() and estado(page) == 2 and midia()[-1]['estado'] == 'pausado'
        page.evaluate("document.querySelector('#audio-voz').play()")  # a ligação acabou
        esperar(lambda: estado(page) == 1, msg='o vídeo voltou')
        esperar(tocando, msg='o áudio voltou')
        time.sleep(1.5)
        assert tocando() and estado(page) == 1 and midia()[-1]['estado'] == 'tocando'
    # Pausado de propósito durante a ligação: a volta do som não toca o vídeo
    page.evaluate("document.querySelector('#audio-voz').pause()")
    esperar(lambda: estado(page) == 2, msg='pausou')
    mandar('pausar')
    page.evaluate("document.querySelector('#audio-voz').play()")
    time.sleep(1.5)
    assert estado(page) == 2 and not tocando()
    assert not erros, erros
    ctx.close()


@caso('23. Linha do canal na caixa de legenda: foto, inscrever-se, compartilhar e copiar (P31)')
def t_canal(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    foto_svg = ("<svg xmlns='http://www.w3.org/2000/svg' width='176' height='176'><rect width='176' height='176' fill='#c4302b'/>"
                "<circle cx='88' cy='88' r='48' fill='#fff'/></svg>")
    page.route('https://yt3.ggpht.com/ok*', lambda r: r.fulfill(content_type='image/svg+xml', body=foto_svg))
    page.route('https://yt3.ggpht.com/ruim*', lambda r: r.abort())
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    # Fora do app: só compartilhar e copiar (o navegador não abre o canal nem inscreve)
    expect(page.locator('#btn-canal')).to_be_hidden()
    expect(page.locator('#btn-inscrever')).to_be_hidden()
    expect(page.locator('#btn-compartilhar')).to_be_visible()
    expect(page.locator('#btn-copiar-link')).to_be_visible()
    time.sleep(0.5)

    msgs = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]
    chamar = lambda fn, d: page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    inscrever = page.locator('#btn-inscrever')
    toast = page.locator('#toast')

    def canal(**k):
        d = dict(video=ID, estado='ok', nome='Canal de teste', foto='https://yt3.ggpht.com/ok=s176', id='UCabc',
                 url='https://www.youtube.com/channel/UCabc', inscritos=1000, inscrito=False, conta='sim', detalhe='')
        d.update(k)
        chamar('ldCanal', d)

    def resposta(**k):
        d = dict(canal='UCabc', estado='ok', pedido=True, inscrito=None, detalhe='')
        d.update(k)
        chamar('ldInscricao', d)

    def abrir(apk):
        page.goto(base + f'?mock=1&app=android&apk={apk}')
        page.evaluate("new Promise((ok) => { const r = indexedDB.deleteDatabase('ld-leituras'); r.onsuccess = r.onerror = r.onblocked = ok; })")  # P47
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
        expect(page.locator('#tela-assistir')).to_be_visible()
        esperar(lambda: estado(page) == 1, msg='vídeo tocando')

    # App antigo: os quatro apagados e só com o aviso; nada vai ao app
    abrir(39)
    assert not msgs('canal')
    for sel in ('#btn-canal', '#btn-inscrever', '#btn-compartilhar', '#btn-copiar-link'):
        expect(page.locator(sel)).to_have_class(re.compile(r'\bapagado\b'))
        page.click(sel)
        expect(toast).to_have_text('Atualize o app para usar este botão.')
        page.evaluate("document.querySelector('#toast').hidden = true")
    assert not (msgs('abrirCanal') or msgs('inscrever') or msgs('compartilhar') or msgs('copiarTexto'))

    # App 40: pede o canal ao abrir; enquanto não chega, Inscrever-se apagado e só avisa
    abrir(40)
    assert msgs('canal') == [{'acao': 'canal', 'video': ID, 'novo': False}], msgs('canal')
    expect(inscrever).to_have_class(re.compile(r'\bapagado\b'))
    inscrever.click()
    expect(toast).to_have_text('Carregando o canal…')
    assert not msgs('inscrever')
    canal(video='outroVideo1', nome='Outro')  # resposta de um vídeo anterior: ignora
    expect(inscrever).to_have_class(re.compile(r'\bapagado\b'))
    # Foto que não abre: fica a inicial do canal; depois, a foto
    canal(foto='https://yt3.ggpht.com/ruim')
    expect(page.locator('#canal-foto img')).to_have_count(0)
    expect(page.locator('#canal-foto')).to_have_text('C')
    canal()
    expect(page.locator('#canal-foto img')).to_have_count(1)
    expect(inscrever).to_have_text('Inscrever-se')
    expect(inscrever).not_to_have_class(re.compile(r'apagado'))

    # Tamanhos: os quatro com 32 px, o meio na mesma linha, na ordem pedida e dentro da caixa; a fala segue no meio
    medir = """() => {
      const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left, d: b.right, h: b.height, w: b.width, m: b.top + b.height / 2, b: b.bottom, t: b.top }; };
      return { itens: ['#btn-canal', '#btn-inscrever', '#btn-compartilhar', '#btn-copiar-link'].map(r), caixa: r('#caixa-legenda'), atual: r('#fala-atual') };
    }"""

    def conferir_medidas():
        time.sleep(0.4)
        m = page.evaluate(medir)
        it, cx = m['itens'], m['caixa']
        assert all(abs(i['h'] - 32) < 0.2 and abs(i['m'] - it[0]['m']) < 0.2 for i in it), it
        assert all(abs(it[k]['w'] - 32) < 0.2 for k in (0, 2, 3)), it
        assert abs((it[0]['x'] - cx['x']) - (cx['d'] - it[3]['d'])) < 0.6, m  # mesma margem dos dois lados
        assert all(it[k]['d'] < it[k + 1]['x'] for k in range(3)), it
        assert it[0]['t'] > cx['t'] and m['atual']['t'] >= it[0]['b'], m
        assert m['atual']['b'] <= cx['b'], m
        return m

    for larg, alt in ((360, 640), (412, 915)):
        page.set_viewport_size({'width': larg, 'height': alt})
        m = conferir_medidas()
        assert abs(m['atual']['m'] - m['caixa']['m']) < 2, m
        page.keyboard.press('v')
        m = conferir_medidas()
        assert abs(m['atual']['m'] - m['caixa']['m']) < 2, m
        page.keyboard.press('v')
        page.screenshot(path=os.path.join(CAPTURAS, f'p31-inscrever-{larg}.png'))
    page.set_viewport_size({'width': 360, 'height': 640})

    # Inscrever: muda na hora, manda ao app e fica
    inscrever.click()
    expect(inscrever).to_have_text('Inscrito')
    assert msgs('inscrever') == [{'acao': 'inscrever', 'canal': 'UCabc', 'inscrever': True}], msgs('inscrever')
    inscrever.click()  # ainda sem resposta: só o aviso
    expect(toast).to_have_text('Aguarde a resposta do YouTube.')
    assert len(msgs('inscrever')) == 1
    resposta(canal='UCoutro', estado='erro')  # de outro canal: ignora
    expect(inscrever).to_have_text('Inscrito')
    resposta(inscrito=True)
    expect(inscrever).to_have_text('Inscrito')
    expect(inscrever).to_have_class(re.compile(r'\binscrito\b'))
    page.screenshot(path=os.path.join(CAPTURAS, 'p31-inscrito-360.png'))
    # Cancelar: pergunta; "Voltar" não muda nada; confirmado, muda na hora
    inscrever.click()
    expect(page.locator('#dialogo-texto')).to_have_text('Cancelar inscrição em Canal de teste?')
    page.screenshot(path=os.path.join(CAPTURAS, 'p31-cancelar-360.png'))
    page.click('#dialogo-cancelar')
    expect(inscrever).to_have_text('Inscrito')
    assert len(msgs('inscrever')) == 1
    inscrever.click()
    page.click('#dialogo-ok')
    expect(inscrever).to_have_text('Inscrever-se')
    assert msgs('inscrever')[-1] == {'acao': 'inscrever', 'canal': 'UCabc', 'inscrever': False}
    resposta(pedido=False, inscrito=False)
    expect(inscrever).to_have_text('Inscrever-se')
    # Erro: volta ao que era, avisa e lê o canal de novo (não se sabe como ficou)
    n = len(msgs('canal'))
    inscrever.click()
    expect(inscrever).to_have_text('Inscrito')
    resposta(estado='recusado')
    expect(inscrever).to_have_text('Inscrever-se')
    expect(toast).to_have_text('O YouTube não aceitou. Tente de novo mais tarde.')
    assert len(msgs('canal')) == n + 1 and msgs('canal')[-1]['novo'] is True
    canal()
    # Erro em que o app sabe como ficou: vale o que ele diz
    inscrever.click()
    resposta(estado='erro', inscrito=True)
    expect(inscrever).to_have_text('Inscrito')
    # Sem conta: só o aviso
    canal(inscrito=None, conta='nao')
    n = len(msgs('inscrever'))
    inscrever.click()
    expect(toast).to_have_text(re.compile('entre na sua conta do YouTube pelo botão Entrar'))
    expect(inscrever).to_have_text('Inscrever-se')
    assert len(msgs('inscrever')) == n
    canal()

    # Foto: pausa e abre o canal; ao voltar, continua no mesmo ponto e a inscrição é lida de novo
    page.evaluate('window.__ld.S.player.irPara(12)')
    if estado(page) != 1:
        page.click('#btn-play')
    esperar(lambda: estado(page) == 1 and exibida(page) >= 5, msg='tocando na fala 6')
    page.click('#btn-canal')
    esperar(lambda: estado(page) == 2, msg='pausou')
    assert msgs('abrirCanal') == [{'acao': 'abrirCanal', 'url': 'https://www.youtube.com/channel/UCabc'}]
    antes, n = tempo(page), len(msgs('canal'))
    chamar('ldCanalPagina', {'estado': 'aberto', 'detalhe': ''})
    assert len(msgs('canal')) == n
    chamar('ldCanalPagina', {'estado': 'fechado', 'detalhe': ''})
    assert len(msgs('canal')) == n + 1 and msgs('canal')[-1]['novo'] is True
    canal(inscrito=True)
    expect(inscrever).to_have_text('Inscrito')
    assert abs(tempo(page) - antes) < 0.1 and estado(page) == 2

    # Compartilhar: link no segundo atual e título; copiar: o link do vídeo, sem o tempo
    page.evaluate('window.__ld.S.player.irPara(12.9)')
    esperar(lambda: exibida(page) == 5, msg='fala 6')
    page.click('#btn-compartilhar')
    assert msgs('compartilhar')[-1] == {'acao': 'compartilhar', 'texto': f'https://youtu.be/{ID}?t=12', 'titulo': 'Vídeo de teste'}, msgs('compartilhar')
    page.click('#btn-copiar-link')
    assert msgs('copiarTexto')[-1]['texto'] == f'https://youtu.be/{ID}', msgs('copiarTexto')  # P33: o link, não a fala
    page.evaluate("document.querySelector('#toast').hidden = true")
    chamar('ldCopiado', {'ok': True, 'detalhe': '', 'avisoDoSistema': True})  # Android 13+: já avisou
    expect(toast).to_be_hidden()
    chamar('ldCopiado', {'ok': True, 'detalhe': '', 'avisoDoSistema': False})
    expect(toast).to_have_text('Link copiado.')
    chamar('ldCopiado', {'ok': False, 'detalhe': 'x', 'avisoDoSistema': False})
    expect(toast).to_have_text('Não consegui copiar.')

    # Gestos da caixa: segurar ou arrastar a partir de um botão não mexe na fala; na fala, tudo como antes
    i = exibida(page)
    for sel in ('#btn-compartilhar', '#btn-canal'):
        cx = page.locator(sel).bounding_box()
        page.mouse.move(cx['x'] + 16, cx['y'] + 16)
        page.mouse.down()
        page.mouse.move(cx['x'] + 170, cx['y'] + 18, steps=5)
        page.mouse.up()
    expect(page.locator('#cartao-palavra')).to_be_hidden()
    assert exibida(page) == i, 'arrastar a partir do botão mudou a fala'
    arrastar(page, '#caixa-legenda', -150)
    esperar(lambda: exibida(page) == i + 1, msg='arrastar a caixa segue valendo')
    tocar_rapido(page, '#caixa-l1 .palavra:first-child')
    expect(page.locator('#cartao-palavra')).to_be_visible()
    page.click('#cp-fechar')

    # Trecho A–B: o selo fica embaixo da linha, sem encostar nela nem na fala
    page.evaluate('window.__ld.S.ab = { a: window.__ld.S.exibida, b: window.__ld.S.exibida + 1 }')
    page.click('#btn-modo-legenda')
    page.click('#btn-modo-legenda')
    page.evaluate("""() => { const d = document.querySelector('#dica-ab'); d.hidden = false; d.classList.add('ativo');
        d.textContent = '⟲ Repetindo A–B · 0:13 → 0:17 · 2 falas'; }""")
    time.sleep(0.4)
    m = page.evaluate("""() => { const r = (s) => document.querySelector(s).getBoundingClientRect();
        return { linha: r('#caixa-topo').bottom, selo: [r('#dica-ab').top, r('#dica-ab').bottom], ant: r('#fala-ant').top, atual: r('#fala-atual').top }; }""")
    assert m['linha'] <= m['selo'][0] and m['selo'][1] <= m['ant'] + 0.5 and m['selo'][1] <= m['atual'], m
    page.screenshot(path=os.path.join(CAPTURAS, 'p31-ab-360.png'))

    # Deitado em tela cheia: a linha some junto com a caixa
    page.evaluate("document.body.classList.add('imersivo')")
    expect(page.locator('#caixa-topo')).to_be_hidden()
    page.evaluate("document.body.classList.remove('imersivo')")

    # Falha ao ler o canal: tenta de novo uma vez; sem os dados, o toque avisa e pede outra vez
    abrir(40)
    canal(estado='erro', nome='', foto='', url='', id='', inscrito=None, conta='')
    n = len(msgs('canal'))
    esperar(lambda: len(msgs('canal')) == n + 1, msg='nova tentativa')
    canal(estado='erro', nome='', foto='', url='', id='', inscrito=None, conta='')
    time.sleep(3.6)
    assert len(msgs('canal')) == n + 1, 'tentou mais de uma vez sozinho'
    page.click('#btn-canal')
    expect(toast).to_have_text(re.compile('Não foi possível falar com o YouTube'))
    assert len(msgs('canal')) == n + 2 and not msgs('abrirCanal')
    assert not erros, erros
    ctx.close()


@caso('25. Curtir e não curtir o vídeo, ao lado do Inscrever-se (P34)')
def t_curtir_video(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    expect(page.locator('#curtir-video')).to_be_hidden()  # fora do app não há como curtir
    time.sleep(0.5)

    msgs = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]
    chamar = lambda fn, d: page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    curtir, nao, toast = page.locator('#btn-curtir'), page.locator('#btn-nao-curtir'), page.locator('#toast')

    def canal(**k):
        d = dict(video=ID, estado='ok', nome='Canal de teste', foto='', id='UCabc', url='https://www.youtube.com/channel/UCabc',
                 inscritos=1000, inscrito=False, curtida='', conta='sim', detalhe='')
        d.update(k)
        chamar('ldCanal', d)

    def resposta(**k):
        d = dict(video=ID, estado='ok', tipo='', curtida=None, detalhe='')
        d.update(k)
        chamar('ldCurtidaVideo', d)

    def abrir(apk):
        page.goto(base + f'?mock=1&app=android&apk={apk}')
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
        expect(page.locator('#tela-assistir')).to_be_visible()
        esperar(lambda: estado(page) == 1, msg='vídeo tocando')

    def marcados(c, n):
        expect(curtir).to_have_attribute('aria-pressed', 'true' if c else 'false')
        expect(nao).to_have_attribute('aria-pressed', 'true' if n else 'false')
        assert page.evaluate("[...document.querySelectorAll('.btn-polegar')].map(b => b.classList.contains('ativa'))") == [c, n]

    # App 40: o canal funciona, os polegares ficam apagados e só avisam
    abrir(40)
    canal()
    expect(page.locator('#btn-inscrever')).not_to_have_class(re.compile('apagado'))
    for b in (curtir, nao):
        expect(b).to_have_class(re.compile(r'\bapagado\b'))
        b.click()
        expect(toast).to_have_text('Atualize o app para usar este botão.')
        page.evaluate("document.querySelector('#toast').hidden = true")
    marcados(False, False)

    # App 41: enquanto o canal não chega, apagado
    abrir(41)
    expect(curtir).to_have_class(re.compile(r'\bapagado\b'))
    curtir.click()
    expect(toast).to_have_text('Carregando o canal…')
    assert not msgs('curtirVideo')
    canal()
    expect(curtir).not_to_have_class(re.compile('apagado'))
    marcados(False, False)

    # Medidas: à direita do Inscrever-se, mesma altura e mesmo meio, sem encostar nem cortar nada; em 320 px também
    medir = """() => {
      const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { x: b.left, d: b.right, h: b.height, w: b.width, m: b.top + b.height / 2, }; };
      const b = document.querySelector('#btn-inscrever'), t = document.createRange(); t.selectNodeContents(b);
      const texto = t.getBoundingClientRect(), pilula = b.getBoundingClientRect();
      return { folga: Math.min(texto.left - pilula.left, pilula.right - texto.right), itens: ['#btn-canal', '#btn-inscrever', '#btn-curtir', '#btn-nao-curtir', '#btn-compartilhar', '#btn-copiar-link'].map(r), caixa: r('#caixa-legenda') };
    }"""
    for larg, alt in ((320, 568), (360, 640), (412, 915)):
        page.set_viewport_size({'width': larg, 'height': alt})
        for ins, cur in ((False, 'curti'), (True, 'naoCurti'), (False, '')):
            canal(inscrito=ins, curtida=cur)
            time.sleep(0.35)
            m = page.evaluate(medir)
            it, cx = m['itens'], m['caixa']
            assert all(abs(i['h'] - 32) < 0.2 and abs(i['m'] - it[0]['m']) < 0.2 for i in it), it
            assert abs(it[2]['w'] - it[3]['w']) < 0.2 and abs(it[2]['d'] - it[3]['x']) < 0.2, it  # a pílula: dois lados iguais
            assert all(it[k + 1]['x'] - it[k]['d'] >= 3.9 for k in (0, 1, 3, 4)), (larg, it)
            assert m['folga'] >= 6 and it[5]['d'] <= cx['d'], (larg, m)  # a palavra inteira dentro da pílula
            assert abs((it[0]['x'] - cx['x']) - (cx['d'] - it[5]['d'])) < 0.6, (larg, m)
            page.locator('#caixa-legenda').screenshot(path=os.path.join(CAPTURAS, f'p34-{larg}-{"inscrito" if ins else "inscrever"}-{cur or "nada"}.png'))
    page.set_viewport_size({'width': 360, 'height': 640})

    # Curtir: marca na hora, manda ao app; sem resposta ainda, só o aviso; de outro vídeo, ignora
    curtir.click()
    marcados(True, False)
    assert msgs('curtirVideo') == [{'acao': 'curtirVideo', 'video': ID, 'tipo': 'curtir'}], msgs('curtirVideo')
    nao.click()
    expect(toast).to_have_text('Aguarde a resposta do YouTube.')
    assert len(msgs('curtirVideo')) == 1
    resposta(video='outroVideo1', estado='erro')
    canal(curtida='')  # leitura que chegou no meio: vale o toque
    marcados(True, False)
    resposta(curtida='curti')
    marcados(True, False)
    # Não curtir troca um pelo outro; tocar no marcado tira
    nao.click()
    marcados(False, True)
    assert msgs('curtirVideo')[-1]['tipo'] == 'naoCurtir'
    resposta(curtida='naoCurti')
    nao.click()
    marcados(False, False)
    assert msgs('curtirVideo')[-1]['tipo'] == 'tirarNaoCurtir'
    resposta(curtida='')
    curtir.click()
    resposta(curtida='curti')
    curtir.click()
    marcados(False, False)
    assert msgs('curtirVideo')[-1]['tipo'] == 'tirarCurtida'
    resposta(curtida='')
    # Erro: volta ao de antes, avisa e lê de novo; se o app sabe como ficou, vale o que ele diz
    n = len(msgs('canal'))
    curtir.click()
    resposta(estado='recusado')
    marcados(False, False)
    expect(toast).to_have_text('O YouTube não aceitou. Tente de novo mais tarde.')
    assert len(msgs('canal')) == n + 1 and msgs('canal')[-1]['novo'] is True
    canal()
    curtir.click()
    resposta(estado='semInternet', curtida='')
    marcados(False, False)
    expect(toast).to_have_text(re.compile('Sem internet'))
    assert len(msgs('canal')) == n + 1
    # Sem conta: só o aviso
    canal(inscrito=None, curtida=None, conta='nao')
    n = len(msgs('curtirVideo'))
    curtir.click()
    expect(toast).to_have_text(re.compile('Para curtir, entre na sua conta do YouTube pelo botão Entrar'))
    marcados(False, False)
    assert len(msgs('curtirVideo')) == n
    # O toque no polegar não muda de fala nem abre o cartão da palavra; outro vídeo começa sem marca
    canal(curtida='curti')
    marcados(True, False)
    page.evaluate('window.__ld.S.player.irPara(12)')
    esperar(lambda: exibida(page) == 5, msg='fala 6')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausado')
    i = exibida(page)
    curtir.click()
    resposta(curtida='')
    assert exibida(page) == i and page.locator('#cartao-palavra').is_hidden()
    canal(curtida='curti')
    page.evaluate("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=IIIIIIIIIII')")
    esperar(lambda: page.evaluate("document.querySelector('#btn-curtir').getAttribute('aria-pressed')") == 'false', msg='vídeo novo sem marca')
    assert not erros, erros
    ctx.close()


@caso('24. Toque dos lados da legenda não muda de fala, só deslizar (P38); botões de pausa/play no toque do vídeo (P35)')
def t_toque_dos_lados(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2)
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    page.click('#btn-tocar-grande')
    esperar(lambda: estado(page) == 1, msg='tocando')

    def tocar(x, y):
        page.mouse.move(x, y)
        page.mouse.down()
        time.sleep(0.05)
        page.mouse.up()

    caixa = page.locator('#caixa-legenda').bounding_box()
    esq, dir_ = caixa['x'] + 12, caixa['x'] + caixa['width'] - 12
    meio = caixa['y'] + caixa['height'] / 2
    cartao, retorno = page.locator('#cartao-palavra'), page.locator('#retorno-gesto')
    botao = page.locator('#btn-play-video')
    fica = lambda v, seg: all((time.sleep(0.1), controles(page) == v)[1] for _ in range(int(seg * 10)))

    time.sleep(3)  # entrada suave
    # Tocando: o toque mostra pausa e tela cheia, aos poucos, sem parar o vídeo; somem sozinhos em 2 s
    assert controles(page) == 'nada', controles(page)
    page.evaluate("""() => { window.__op = []; const r = () => { window.__op.push(['#btn-play-video', '#btn-tela-cheia'].map((q) => Number(getComputedStyle(document.querySelector(q)).opacity)));
        if (window.__op.length < 400) requestAnimationFrame(r); }; r(); }""")
    t0 = time.time()
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='pausa e tela cheia à mostra')
    v, c = page.locator('#area-video').bounding_box(), botao.bounding_box()
    assert abs((c['x'] + c['width'] / 2) - (v['x'] + v['width'] / 2)) < 1, (c, v)
    assert abs((c['y'] + c['height'] / 2) - (v['y'] + v['height'] / 2)) < 1, (c, v)
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-pausa-360.png'))
    esperar(lambda: controles(page) == 'nada', msg='sumiram sozinhos')
    assert 2.0 < time.time() - t0 < 2.9, f'ficaram {time.time() - t0:.2f} s'
    for k in (0, 1):  # entraram e saíram aos poucos
        op = [o[k] for o in page.evaluate('window.__op')]
        auge = op.index(1)
        assert any(0.02 < o < 0.98 for o in op[:auge]) and any(0.02 < o < 0.98 for o in op[auge:]), ('de uma vez', k, op)
    assert estado(page) == 1, 'o toque no vídeo pausou'
    # Segundo toque fora dos botões: somem antes dos 2 s, tocando
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='à mostra')
    t0 = time.time()
    tocar_fora(page)
    esperar(lambda: controles(page) == 'nada', msg='sumiram no toque')
    assert time.time() - t0 < 1 and estado(page) == 1
    # Pausa: vira play, com movimento, e fica até tocar no play
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='à mostra')
    botao.click()
    assert controles(page) == 'play', 'o ícone não mudou na hora'
    movimento = "() => ['#btn-play-video', '#btn-play-video .ico-play', '#btn-play-video .ico-pausa path'].map((q) => getComputedStyle(document.querySelector(q)).animationName)"
    assert page.evaluate(movimento) == ['play-video-pulo', 'play-video-desliza', 'play-video-junta'], page.evaluate(movimento)
    esperar(lambda: estado(page) == 2, msg='pausou')
    expect(botao).to_have_attribute('aria-label', 'Tocar')
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-play-360.png'))
    assert fica('play', 3), 'pausado, os botões sumiram sozinhos'
    # Deslizar em cima do botão muda de fala, continua pausado e o botão volta depois do aviso
    i = exibida(page)
    arrastar(page, '#btn-play-video', -100)
    esperar(lambda: exibida(page) == i + 1, msg='deslizar no botão avança')
    assert controles(page) != 'play', 'o botão ficou por cima do aviso de Avançar'
    esperar(lambda: controles(page) == 'play', msg='o botão voltou')
    assert estado(page) == 2, 'deslizar no botão fez tocar'
    # Pausado, toque fora: imagem limpa, sem tocar; outro toque traz de volta
    tocar_fora(page)
    esperar(lambda: controles(page) == 'nada', msg='pausado e limpo')
    assert fica('nada', 1) and estado(page) == 2
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-limpo-360.png'))
    tocar_fora(page)
    esperar(lambda: controles(page) == 'play', msg='voltaram')
    # Play: vira pausa e some em 2 s
    botao.click()
    assert controles(page) == 'pausa'
    esperar(lambda: estado(page) == 1, msg='tocou')
    esperar(lambda: controles(page) == 'nada', limite=3, msg='sumiram depois do play')
    # Botão amarelo de baixo: não mostra nada no vídeo; com os botões à mostra, o do meio acompanha
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausou pelo botão amarelo')
    assert fica('nada', 0.5)
    tocar_fora(page)
    esperar(lambda: controles(page) == 'play', msg='à mostra')
    page.click('#btn-play')
    esperar(lambda: controles(page) == 'pausa', msg='acompanhou o botão amarelo')
    esperar(lambda: controles(page) == 'nada', msg='sumiram')
    # Segurar (2×) com o vídeo pausado e os botões à mostra: somem enquanto segura e voltam ao soltar
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='à mostra')
    botao.click()
    esperar(lambda: estado(page) == 2, msg='pausou')
    page.mouse.move(v['x'] + 40, v['y'] + 60)
    page.mouse.down()
    esperar(lambda: estado(page) == 1 and controles(page) == 'nada', msg='2× sem botões')
    page.mouse.up()
    esperar(lambda: estado(page) == 2 and controles(page) == 'play', msg='pausado de novo, com os botões')
    tocar_fora(page)
    esperar(lambda: controles(page) == 'nada', msg='limpo')

    # P38: o toque dos lados não muda de fala, nos dois modos nem em toques seguidos; deslizar muda
    page.evaluate('window.__ld.S.player.irPara(12)')
    esperar(lambda: exibida(page) == 5, msg='fala 6')
    for _ in range(2):
        time.sleep(0.5)
        for x, y in ((dir_, meio), (dir_, meio), (esq, meio), (esq, caixa['y'] + caixa['height'] - 12)):
            tocar(x, y)
            time.sleep(0.25)
            assert exibida(page) == 5, 'o toque do lado mudou de fala'
        assert estado(page) == 2, 'o toque do lado fez tocar'
        expect(cartao).to_be_hidden()
        arrastar(page, '#caixa-legenda', -100)
        esperar(lambda: exibida(page) == 6, msg='deslizar avança')
        expect(retorno).to_have_text('Avançar')
        arrastar(page, '#caixa-legenda', 100)
        esperar(lambda: exibida(page) == 5, msg='deslizar volta')
        page.keyboard.press('v')

    # Palavra (ou bem perto dela): significado, sem mudar de fala; tocar fora com o cartão aberto só fecha
    for desvio in (0, 6):
        p = page.locator('#caixa-l1 .palavra').first.bounding_box()
        tocar(p['x'] + 2 - desvio, p['y'] + p['height'] / 2)
        expect(cartao).to_be_visible()
        assert exibida(page) == 5
        tocar(dir_, meio)
        expect(cartao).to_be_hidden()
        time.sleep(0.3)
        assert exibida(page) == 5, 'fechar o cartão mudou de fala'
    # Menu da tradução aberto: o toque na legenda só fecha o menu
    page.click('#btn-traducao')
    expect(page.locator('#menu-traducao')).to_be_visible()
    tocar(esq, meio)
    expect(page.locator('#menu-traducao')).to_be_hidden()
    assert exibida(page) == 5, 'fechar o menu mudou de fala'
    # Textos que explicam os gestos
    page.click('#btn-ajustes')
    page.click('#btn-ver-gestos')
    expect(page.locator('#tela-gestos .dica-pequena')).to_have_text('Cada deslize pula uma fala.')
    time.sleep(0.5)
    page.screenshot(path=os.path.join(CAPTURAS, 'p38-gestos-360.png'))
    assert not erros, erros
    ctx.close()


@caso('26. Botão de tela cheia no canto da imagem do vídeo; "Desativar legenda" só em tela cheia (P35)')
def t_tela_cheia(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    pe, deitado = {'width': 360, 'height': 780}, {'width': 780, 'height': 360}
    ctx = browser.new_context(locale='pt-BR', viewport=pe, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    page.goto(base + '?mock=1&app=android&apk=42')
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    esperar(lambda: estado(page) == 1, msg='tocando')
    page.evaluate('window.__ld.S.player.irPara(22.6)')
    esperar(lambda: exibida(page) == 10, msg='fala 11')

    def formato(prop, video=ID):
        page.evaluate("(m) => window.postMessage(m, '*')", dict(
            ldFaixas=True, versao=8, video=video, faixas=[], fontes=[], status='OK', temResposta=True, prop=prop))
        time.sleep(0.2)

    def folgas(prop):
        """Folga (direita, baixo) do botão até o canto da imagem, e a folga dele até a barra do tempo."""
        return page.evaluate("""(f) => { const q = document.querySelector('#player-host').getBoundingClientRect();
            const w = Math.min(q.width, q.height * f), h = Math.min(q.height, q.width / f);
            const b = document.querySelector('#btn-tela-cheia').getBoundingClientRect();
            const barra = document.querySelector('#barra-progresso').getBoundingClientRect();
            return [q.right - (q.width - w) / 2 - b.right, q.bottom - (q.height - h) / 2 - b.bottom, barra.top - b.bottom]; }""", prop)

    perto = lambda v, alvo, tol=1.0: abs(v - alvo) <= tol
    opcao, menu, sobre = page.locator('#op-legenda-tela-cheia'), page.locator('#menu-traducao'), page.locator('#legenda-sobre')

    # Em pé: a 6 px do canto da imagem em qualquer formato; sem o formato (app antigo), vale 16:9
    d, b, _ = folgas(16 / 9)
    assert perto(d, 6) and perto(b, 6), (d, b)
    for prop in (2, 1.33, 2.39, 1.78):
        formato(prop)
        d, b, _ = folgas(prop)
        assert perto(d, 6) and perto(b, 6), (prop, d, b)
    # Anúncio (0) e aviso de outro vídeo não mudam o que já se sabia
    formato(2)
    formato(0)
    formato(1.33, 'OUTROVIDEO0')
    d, b, _ = folgas(2)
    assert perto(d, 6) and perto(b, 6), (d, b)
    # Tocando, girar (ou o botão de tela cheia) amplia sem nada por cima do vídeo, nem de relance
    mostra = "['#barra-topo', '#faixa', '#barra-botoes', '#btn-tela-cheia', '#btn-play-video'].map((q) => Number(getComputedStyle(document.querySelector(q)).opacity))"
    page.evaluate("""() => { window.__op = []; const r = () => { if (document.body.classList.contains('imersivo')) window.__op.push(%s); requestAnimationFrame(r); }; r(); }""" % mostra)
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='botões à mostra em pé')
    page.set_viewport_size(deitado)
    esperar(lambda: page.evaluate('window.__op.length') > 20, msg='quadros em tela cheia')
    assert page.evaluate('window.__op.flat().every((o) => o === 0)'), page.evaluate('window.__op.slice(0, 30)')
    assert estado(page) == 1, 'ampliar pausou'
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-deitado-sem-nada.png'))
    # Um toque traz os botões e as barras; em 2 s some tudo
    tocar_fora(page)
    esperar(lambda: page.evaluate(mostra) == [1, 1, 1, 1, 1], msg='botões e barras')
    esperar(lambda: page.evaluate(mostra) == [0, 0, 0, 0, 0], limite=3, msg='sumiu tudo')
    # Mudar de fala tocando, mesmo com o player avisando "pausado" por um instante, não traz nada; parar de fora, sim
    page.evaluate("() => { const p = window.__ld.S.player; p.pausar(); setTimeout(() => p.tocar(), 150); }")
    for _ in range(10):
        time.sleep(0.1)
        assert page.evaluate(mostra) == [0, 0, 0, 0, 0], page.evaluate(mostra)
    page.evaluate('window.__ld.S.player.pausar()')
    esperar(lambda: controles(page) == 'play', msg='parou de fora: botões à mostra')
    page.click('#btn-play')
    esperar(lambda: estado(page) == 1 and page.evaluate(mostra) == [0, 0, 0, 0, 0], msg='tocou e sumiu tudo')
    # Pausado, toque fora deixa limpo; mudar de fala não suja a imagem
    tocar_fora(page)
    esperar(lambda: controles(page) == 'pausa', msg='à mostra')
    page.click('#btn-play-video')
    esperar(lambda: estado(page) == 2, msg='pausou')
    tocar_fora(page)
    esperar(lambda: page.evaluate(mostra) == [0, 0, 0, 0, 0], msg='pausado e limpo')
    arrastar(page, '#camada-gestos', -150)
    time.sleep(0.8)
    assert page.evaluate(mostra) == [0, 0, 0, 0, 0] and estado(page) == 2
    page.set_viewport_size(pe)
    expect(page.locator('body')).not_to_have_class(re.compile('imersivo'))
    # Pelo botão: pausado, pausa/play e tela cheia ficam na tela ao entrar e ao sair; tocando, entra e sai sem nada
    imersivo = lambda: page.evaluate("!!document.fullscreenElement && document.body.classList.contains('imersivo')")
    tocar_fora(page)
    esperar(lambda: controles(page) == 'play', msg='pausado com os botões')
    for entrou in (True, False):
        page.click('#btn-tela-cheia')
        esperar(lambda: imersivo() == entrou, msg='trocou a tela cheia')
        time.sleep(2.5)
        assert controles(page) == 'play' and estado(page) == 2, ('pausado', entrou, controles(page))
    page.click('#btn-play-video')
    esperar(lambda: estado(page) == 1, msg='tocando')
    for entrou in (True, False):
        esperar(lambda: controles(page) == 'nada', msg='sem nada')
        tocar_fora(page)
        esperar(lambda: controles(page) == 'pausa', msg='à mostra')
        page.evaluate('window.__op = []')
        page.click('#btn-tela-cheia')
        esperar(lambda: imersivo() == entrou, msg='trocou a tela cheia')
        assert controles(page) == 'nada' and estado(page) == 1, ('tocando', entrou, controles(page))
        if entrou:
            time.sleep(0.4)
            assert page.evaluate(mostra) == [0, 0, 0, 0, 0], page.evaluate(mostra)
    page.click('#btn-play')
    esperar(lambda: estado(page) == 2, msg='pausou')
    page.evaluate('window.__ld.S.player.irPara(22.6)')
    esperar(lambda: exibida(page) == 10, msg='fala 11')
    tocar_fora(page)
    esperar(lambda: controles(page) == 'play', msg='pausado com os botões')
    time.sleep(0.4)
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-em-pe.png'))
    # Em pé o menu não tem a opção
    page.click('#btn-traducao')
    expect(menu).to_be_visible()
    expect(opcao).to_be_hidden()
    expect(page.locator('.menu-linha')).to_be_hidden()

    # Deitado: o menu aberto fecha; pausado, os botões continuam; o de tela cheia na imagem, logo acima da barra do tempo
    page.set_viewport_size(deitado)
    expect(page.locator('body')).to_have_class(re.compile('imersivo'))
    expect(menu).to_be_hidden()
    time.sleep(0.4)
    for prop in (2, 1.33, 1.78):
        formato(prop)
        d, b, barra = folgas(prop)
        assert perto(d, 6) and b >= 6 and 0 <= barra <= 6, (prop, d, b, barra)
    assert controles(page) == 'play', 'pausado, os botões sumiram ao ampliar'
    # A legenda não fica debaixo de nenhum botão: curta, na linha do de tela cheia; larga ou alta, acima dele, e o do
    # meio sobe o que faltar
    falas = {'curta': ('Line 11 of the test, with words.', 'Linha 11 do teste, com ação.'),
             'larga': ('One single line that is really wide enough to reach the button on the right', 'Uma linha só, larga o bastante para chegar até o botão do lado direito'),
             'alta': ('A very long sentence that needs two whole lines on the screen of the phone, even when it is on its side and wide',
                      'Uma frase bem comprida, que precisa de duas linhas inteiras na tela do celular, mesmo com ele deitado e bem largo')}
    for prop in (2, 1.33):
        formato(prop)
        for nome, (l1, l2) in falas.items():
            page.evaluate("""([a, b]) => { const f = document.querySelectorAll('#legenda-sobre > div'); f[0].textContent = a; f[1].textContent = b; }""", [l1, l2])
            time.sleep(0.5)
            r = page.evaluate("""() => { const c = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
                return { l1: c('#legenda-sobre .l1'), l2: c('#legenda-sobre .l2'), play: c('#btn-play-video'), cheia: c('#btn-tela-cheia'), barra: c('#barra-progresso'), topo: c('.caixa-titulo') }; }""")
            bate = lambda a, b: a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
            page.screenshot(path=os.path.join(CAPTURAS, f'p35-deitado-{nome}-{prop}.png'))
            for l in ('l1', 'l2'):
                assert not any(bate(r[l], r[q]) for q in ('play', 'cheia', 'barra')), (prop, nome, l, r)
            assert not bate(r['play'], r['topo']), (prop, nome, r)
            if nome == 'curta':
                assert abs((r['play'][1] + r['play'][3]) / 2 - deitado['height'] / 2) < 16, ('longe do meio', r)
    page.evaluate("([a, b]) => { const f = document.querySelectorAll('#legenda-sobre > div'); f[0].textContent = a; f[1].textContent = b; }", list(falas['curta']))
    formato(2)
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-deitado.png'))
    page.click('#btn-traducao')
    expect(opcao).to_be_visible()
    expect(opcao).to_have_attribute('aria-checked', 'false')
    time.sleep(0.5)
    m = menu.bounding_box()
    assert m['y'] >= 0 and m['y'] + m['height'] <= deitado['height'], m
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-menu.png'))

    # Desativar: some a original e a tradução; o ajuste fica guardado
    expect(sobre).to_be_visible()
    opcao.click()
    expect(menu).to_be_hidden()
    expect(sobre).to_be_hidden()
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.ajustes')).legendaTelaCheia") is False
    time.sleep(0.4)
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-sem-legenda.png'))
    # Em pé a caixa mostra as falas do mesmo jeito
    page.set_viewport_size(pe)
    expect(page.locator('body')).not_to_have_class(re.compile('imersivo'))
    expect(page.locator('#caixa-l1')).to_be_visible()
    expect(page.locator('#caixa-l1')).to_have_text('Line 11 of the test, with words.')
    expect(page.locator('#caixa-l2')).to_be_visible()
    page.click('#btn-traducao')
    expect(menu).to_be_visible()
    expect(opcao).to_be_hidden()
    page.click('#menu-traducao [data-modo="pausado"]')  # em pé, os modos da tradução não mexem na opção
    assert page.evaluate('window.__ld.S.ajustes.legendaTelaCheia') is False

    # De novo deitado: segue desativada; a opção marcada traz de volta
    page.set_viewport_size(deitado)
    expect(page.locator('body')).to_have_class(re.compile('imersivo'))
    expect(sobre).to_be_hidden()
    page.click('#btn-traducao')
    expect(opcao).to_have_attribute('aria-checked', 'true')
    time.sleep(0.5)
    page.screenshot(path=os.path.join(CAPTURAS, 'p35-menu-desativada.png'))
    opcao.click()
    expect(sobre).to_be_visible()
    # Desativada, escolher um modo que mostra a tradução também traz de volta; "Desativar" a tradução, não
    page.click('#btn-traducao')
    opcao.click()
    expect(sobre).to_be_hidden()
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="desligada"]')
    expect(sobre).to_be_hidden()
    page.click('#btn-traducao')
    page.click('#menu-traducao [data-modo="sempre"]')
    expect(sobre).to_be_visible()
    expect(sobre.locator('.l2')).to_have_text('Linha 11 do teste, com ação.')
    assert not erros, erros
    ctx.close()


@caso('27. "Carregando" dos comentários no meio, na lista e na pesquisa; tela cheia sem o botão da lista (P38)')
def t_carregando_comentarios(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')  # o vídeo já fica com legenda: no app, abre direto
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    time.sleep(0.5)
    page.goto(base + '?mock=1&app=android&apk=49')
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-assistir')).to_be_visible()
    esperar(lambda: estado(page) == 1, msg='vídeo tocando')
    chamar = lambda fn, d: page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    com = lambda i: dict(id=f'c{i}', autor=f'@pessoa{i}', texto=f'Comentário número {i} sobre gatos', curtidas=i)

    def foto(nome):
        page.wait_for_timeout(700)  # fim da entrada da folha e meio da passada da luz
        page.screenshot(path=os.path.join(CAPTURAS, f'p38-{nome}-360.png'))

    def no_meio(bloco, area=None):
        """Roda e título centralizados na largura; com area, o bloco também no meio da altura livre."""
        m = page.evaluate("""([b, a]) => {
          const r = (e) => { const q = e.getBoundingClientRect(); return { x: q.left + q.width / 2, t: q.top, b: q.bottom }; };
          const B = document.querySelector(b);
          return { roda: r(B.querySelector('.roda')), titulo: r(B.querySelector('.com-carregando-titulo')), ultimo: r([...B.children].filter((e) => e.offsetHeight).pop()),
            rol: r(document.querySelector('#comentarios-rolagem')), area: a && r(document.querySelector(a)), anim: getComputedStyle(B.querySelector('.com-carregando-titulo')).animationName };
        }""", [bloco, area])
        assert abs(m['roda']['x'] - m['rol']['x']) < 2 and abs(m['titulo']['x'] - m['rol']['x']) < 2, m
        assert m['roda']['b'] < m['titulo']['t'] + 6 and m['anim'] == 'com-luz', m
        if area:
            assert abs((m['roda']['t'] + m['ultimo']['b']) / 2 - (m['area']['t'] + m['area']['b']) / 2) < 12, m

    lista, busca = page.locator('#comentarios-carregando'), page.locator('#comentarios-busca-carregando')
    linha = page.locator('#comentarios-busca-estado')
    # Lista: 1ª página no meio da área; próxima página no fim da lista
    page.click('#btn-comentarios')
    expect(lista).to_be_visible()
    foto('lista')
    no_meio('#comentarios-carregando', '#comentarios-rolagem')
    chamar('ldComentarios', dict(id=ID, pagina='', estado='ok', total=40, proxima='P2', comentarios=[com(i) for i in range(12)]))
    ao_fim = "() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; }"
    page.evaluate(ao_fim)
    expect(lista).to_be_visible()
    page.evaluate(ao_fim)
    foto('fim-da-lista')
    no_meio('#comentarios-carregando')
    chamar('ldComentarios', dict(id=ID, pagina='P2', estado='ok', total=40, proxima='', comentarios=[com(i) for i in range(12, 20)]))
    expect(lista).to_be_hidden()
    # Pesquisa: lendo o lote, no meio, com o andamento embaixo
    chave_parada(page)
    page.click('#comentarios-lupa')
    expect(busca).to_be_visible()
    expect(busca).to_contain_text('Carregando')
    expect(page.locator('#comentarios-busca-detalhe')).to_have_text('Lendo 40 comentários…')
    expect(linha).to_be_hidden()
    foto('pesquisa')
    no_meio('#comentarios-busca-carregando', '#comentarios-rolagem')
    # Chegou: some, e a linha de estado volta
    chamar('ldComentariosTodos', dict(id=ID, parte=True, total=20, proxima='', comentarios=[com(i) for i in range(20)]))
    chamar('ldComentariosTodos', dict(id=ID, estado='ok', total=-1, falhas=0, proxima=''))
    expect(busca).to_be_hidden()
    expect(linha).to_have_text('Todos os 20 comentários lidos. Pesquise uma palavra, frase ou assunto.')
    # IA procurando: com resultados na tela, acima deles; sem nenhum, no meio
    page.evaluate("localStorage.setItem('ld.chaveGemini', JSON.stringify({ chave: 'AIzaTeste', ok: true, testadaEm: 1 }))")
    page.route('https://generativelanguage.googleapis.com/**', lambda r: None)  # a IA não responde
    page.fill('#comentarios-busca-campo', 'gatos')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(page.locator('#comentarios-busca-detalhe')).to_have_text('20 resultados · IA: 0 de 20…')
    foto('ia-com-resultados')
    assert busca.bounding_box()['height'] < 60, 'o carregando empurrou os resultados'  # P45: faixa numa altura só
    page.fill('#comentarios-busca-campo', 'foguete')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(page.locator('#comentarios-busca-detalhe')).to_have_text('Nenhum comentário com “foguete”. A IA procura os relacionados: 0 de 20…')
    foto('ia-sem-resultados')
    no_meio('#comentarios-busca-carregando', '#comentarios-rolagem')
    page.evaluate("() => { window.ldVoltar(); window.ldVoltar(); }")
    expect(page.locator('#tela-comentarios')).to_be_hidden()
    # Tela cheia (e deitado): sem o botão da lista; ao sair, ele volta, com a mesma escolha
    modo = page.locator('#btn-modo-legenda')
    expect(modo).to_be_visible()
    antes = modo.get_attribute('aria-pressed')
    page.set_viewport_size({'width': 800, 'height': 360})
    esperar(lambda: page.evaluate("document.body.classList.contains('imersivo')"), msg='tela cheia')
    page.wait_for_timeout(300)
    if controles(page) == 'nada':
        tocar_fora(page)
    esperar(lambda: controles(page) != 'nada', msg='botões da tela cheia à mostra')
    expect(page.locator('#btn-traducao')).to_be_visible()
    expect(modo).to_be_hidden()
    foto('tela-cheia')
    page.set_viewport_size({'width': 360, 'height': 640})
    expect(modo).to_be_visible()
    assert modo.get_attribute('aria-pressed') == antes
    assert not erros, erros
    ctx.close()


@caso('28. Comentários de um Short: a mesma janela por cima do YouTube, com voltar, troca de Short e vídeo longo por baixo (P39)')
def t_comentarios_do_short(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    A, B = 'shortAAAAAA', 'shortBBBBBB'
    raiz = "document.documentElement.classList.contains('so-comentarios')"
    com = lambda q, i, **k: dict(id=f'{q}{i}', autor=f'@pessoa{i}', texto=f'Comentário {i} do {q}', curtidas=i, **k)
    invisivel = lambda pg, q: pg.evaluate("(q) => { const e = getComputedStyle(document.querySelector(q)); return e.visibility === 'hidden' && e.opacity === '0'; }", q)

    def abrir(largura, altura, longo):
        ctx = browser.new_context(locale='pt-BR', viewport={'width': largura, 'height': altura}, device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
        page = ctx.new_page()
        erros = []
        page.on('pageerror', lambda e: erros.append(str(e)))
        if longo:
            page.goto(base + '?mock=1')
            page.fill('#campo-link', f'https://youtu.be/{ID}')
            page.set_input_files('#arq-estudo', [en, pt])
            page.click('#btn-abrir')
            expect(page.locator('#tela-assistir')).to_be_visible()
            time.sleep(0.5)
        page.goto(base + '?mock=1&app=android&apk=44')
        return ctx, page, erros

    chamar = lambda pg, fn, d: pg.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    msgs = lambda pg, acao: [m for m in pg.evaluate('window.__msgs') if m.get('acao') == acao]

    def subir(pg, sid):
        """O que o app faz: pede, espera "pronto" e põe a página por cima."""
        n = len(msgs(pg, 'comentariosShortPronto'))
        assert pg.evaluate('(i) => window.ldComentariosDoShort(i)', sid) == 'ok'
        expect(pg.locator('#tela-comentarios')).to_be_hidden()  # ainda por baixo do YouTube
        esperar(lambda: len(msgs(pg, 'comentariosShortPronto')) == n + 1, msg='pronto')
        assert pg.evaluate('window.ldComentariosShortNaTela()') == 'ok'
        expect(pg.locator('#tela-comentarios')).to_be_visible()

    def descer(pg):
        """A folha desceu: a página avisa e o app a põe para trás."""
        n = len(msgs(pg, 'comentariosShortFechou'))
        expect(pg.locator('#tela-comentarios')).to_be_hidden()
        esperar(lambda: len(msgs(pg, 'comentariosShortFechou')) == n + 1, msg='fechou')
        assert pg.evaluate(raiz) is True  # as telas só voltam depois que o YouTube cobriu a página
        pg.evaluate("window.ldComentariosShortFora('')")
        assert pg.evaluate(raiz) is False

    for largura, altura in ((360, 740), (412, 915)):
        # sem nenhum vídeo longo aberto (o caso comum)
        ctx, page, erros = abrir(largura, altura, False)
        assert page.evaluate("window.ldComentariosDoShort('curto')") == 'nao' and page.evaluate(raiz) is False
        assert page.evaluate("window.ldComentariosShortNaTela()") == 'nao'
        subir(page, A)
        assert msgs(page, 'comentarios') == [{'acao': 'comentarios', 'id': A, 'pagina': ''}]
        chamar(page, 'ldComentarios', dict(id=A, pagina='', estado='ok', conta='sim', total=374, proxima='', comentarios=[
            com('A', i, respostas=2 if i == 1 else 0, respostasPagina='RA' if i == 1 else '') for i in range(14)]))
        expect(page.locator('#comentarios-total')).to_have_text('374')
        page.wait_for_timeout(700)
        # só a folha: 70% da altura, o resto transparente (o Short aparece em cima)
        caixa = page.locator('.caixa-comentarios').bounding_box()
        assert abs(caixa['height'] - altura * 0.7) < 2 and abs(caixa['y'] + caixa['height'] - altura) < 2, caixa
        assert invisivel(page, '#tela-biblioteca')
        assert page.evaluate("document.activeElement.id") != 'comentarios-fechar'  # sem o anel branco no X
        for q in ('html', 'body', '#tela-comentarios'):
            assert page.evaluate("(q) => getComputedStyle(document.querySelector(q)).backgroundColor", q) == 'rgba(0, 0, 0, 0)', q
        page.screenshot(path=os.path.join(CAPTURAS, f'p39-short-{largura}.png'), omit_background=True)
        # funções: curtir, respostas, abas, responder
        li = page.locator('#comentarios-lista > li').nth(1)
        li.locator('.comentario-acao').first.click()
        assert msgs(page, 'comentarioCurtir')[-1] == {'acao': 'comentarioCurtir', 'video': A, 'comentario': 'A1', 'tipo': 'curtir'}
        chamar(page, 'ldComentarioAcao', dict(acao='comentarioCurtir', video=A, comentario='A1', estado='ok', minhaCurtida='curti'))
        page.click('#comentarios-aba-recentes')
        assert msgs(page, 'comentarios')[-1] == {'acao': 'comentarios', 'id': A, 'pagina': '', 'ordem': 'recentes'}
        chamar(page, 'ldComentarios', dict(id=A, pagina='', ordem='recentes', estado='ok', total=374, proxima='', comentarios=[com('A', 5)]))
        page.click('#comentarios-aba-principais')
        # voltar do celular: campo → busca → janela, sem sair do Short
        page.click('#comentarios-escrever')
        page.fill('#comentarios-texto', 'Muito bom')
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(CAPTURAS, f'p39-escrever-{largura}.png'), omit_background=True)
        page.click('#comentarios-enviar')
        assert msgs(page, 'comentarioNovo')[-1] == {'acao': 'comentarioNovo', 'video': A, 'texto': 'Muito bom'}
        chamar(page, 'ldComentarioAcao', dict(acao='comentarioNovo', video=A, estado='ok', comentarioNovo=dict(id='N1', autor='@eu', texto='Muito bom')))
        expect(page.locator('#comentarios-lista > li').first).to_contain_text('Muito bom')
        page.click('#comentarios-escrever')
        assert page.evaluate('window.ldVoltar()') == 'ok'
        expect(page.locator('#comentarios-campo-caixa')).to_be_hidden()
        page.click('#comentarios-lupa')
        assert page.evaluate('window.ldVoltar()') == 'ok'
        expect(page.locator('#comentarios-busca')).to_be_hidden()
        expect(page.locator('#tela-comentarios')).to_be_visible()
        # aviso da chave da IA e a pergunta de descartar abrem por cima, visíveis
        page.click('#comentarios-escrever')
        page.fill('#comentarios-texto', 'rascunho')
        assert page.evaluate('window.ldVoltar()') == 'ok'
        expect(page.locator('#dialogo')).to_be_visible()
        page.click('#dialogo-ok')
        expect(page.locator('#comentarios-campo-caixa')).to_be_hidden()
        assert page.evaluate('window.ldVoltar()') == 'ok'
        assert page.evaluate('window.ldVoltar()') == 'ok'  # outro voltar com a folha descendo: nada
        descer(page)
        assert len(msgs(page, 'comentariosShortFechou')) == 1
        expect(page.locator('#tela-biblioteca')).to_be_visible()
        assert not invisivel(page, '#tela-biblioteca')
        # o mesmo Short: a lista continua lá, sem pedir de novo; outro Short: os dele
        pedidos = len(msgs(page, 'comentarios'))
        subir(page, A)
        assert len(msgs(page, 'comentarios')) == pedidos
        expect(page.locator('#comentarios-lista > li')).to_have_count(15)
        page.touchscreen.tap(largura / 2, altura * 0.15)  # toque no Short, fora da folha
        descer(page)
        subir(page, B)
        expect(page.locator('#comentarios-lista > li')).to_have_count(0)
        assert msgs(page, 'comentarios')[-1]['id'] == B
        chamar(page, 'ldComentarios', dict(id=A, pagina='', estado='ok', total=1, proxima='', comentarios=[com('A', 99)]))  # resposta atrasada
        expect(page.locator('#comentarios-lista > li')).to_have_count(0)
        chamar(page, 'ldComentarios', dict(id=B, pagina='', estado='desativados', total=-1, proxima='', comentarios=[]))
        expect(page.locator('#comentarios-aviso')).to_be_visible()
        page.click('#comentarios-fechar')
        descer(page)
        # o app desiste antes de a folha subir (demorou): nada fica para trás
        page.evaluate("(i) => { window.ldComentariosDoShort(i); window.ldComentariosShortFora(''); }", A)
        assert page.evaluate(raiz) is False
        assert page.evaluate("window.ldComentariosShortNaTela()") == 'nao'
        assert not erros, erros
        ctx.close()

    # Short aberto pela página do canal, com um vídeo longo pausado por baixo
    ctx, page, erros = abrir(360, 740, True)
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    esperar(lambda: estado(page) == 1, msg='vídeo tocando')
    chamar(page, 'ldComentarios', dict(id=ID, pagina='', estado='ok', total=40, proxima='', comentarios=[com('longo', 1)]))
    page.evaluate('window.__ld.S.player.pausar()')
    esperar(lambda: estado(page) != 1, msg='vídeo pausado')
    subir(page, A)
    assert invisivel(page, '#tela-assistir')
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(CAPTURAS, 'p39-com-video-longo-360.png'), omit_background=True)
    assert estado(page) != 1
    page.click('#comentarios-fechar')
    descer(page)
    assert estado(page) != 1, 'fechar os comentários do Short tocou o vídeo longo'
    assert msgs(page, 'comentarios')[-1]['id'] == ID
    chamar(page, 'ldComentarios', dict(id=ID, pagina='', estado='ok', total=40, proxima='', comentarios=[com('longo', 1)]))
    expect(page.locator('#comentarios-numero')).to_have_text('40')
    page.evaluate('window.__ld.S.player.tocar()')
    esperar(lambda: estado(page) == 1, msg='vídeo tocando de novo')
    page.click('#btn-comentarios')
    expect(page.locator('#comentarios-lista > li')).to_contain_text('do longo')
    caixa = page.locator('.caixa-comentarios').bounding_box()
    assert abs(caixa['height'] - 740 * 0.78) < 2, caixa  # o vídeo longo continua como era
    esperar(lambda: estado(page) != 1, msg='comentários do vídeo longo pausam')
    page.click('#comentarios-fechar')
    esperar(lambda: estado(page) == 1, msg='e voltam a tocar')
    assert not erros, erros
    ctx.close()


@caso('29. Qualidade da imagem nos Ajustes: a melhor marcada, trocar, automático, outro vídeo, app antigo (P43)')
def t_qualidade(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    outro = 'QUALIDADE02'
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 780}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    for v in (ID, outro):
        page.goto(base + '?mock=1')
        page.fill('#campo-link', f'https://youtu.be/{v}')
        page.set_input_files('#arq-estudo', [en, pt])
        page.click('#btn-abrir')
        expect(page.locator('#tela-assistir')).to_be_visible()
    grupo, chips = page.locator('#grupo-qualidade'), page.locator('#linha-qualidade .chip')
    pedida = lambda: page.evaluate('window.__ld.S.player.qualidadePedida')
    marcadas = lambda: page.locator('#linha-qualidade .chip[aria-pressed="true"]').all_text_contents()

    def abrir(video, apk=48):
        page.goto(base + f'?mock=1&app=android&apk={apk}')
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={video}')")
        esperar(lambda: estado(page) == 1, msg='tocando')

    def avisar(nomes, escolha='melhor', atual='', video=ID):
        ids = {'2160': 'hd2160', '1440': 'hd1440', '1080': 'hd1080', '720': 'hd720', '480': 'large', '360': 'medium', '240': 'small', '144': 'tiny'}
        lista = [dict(id=ids[n.split('p')[0]] + (':616' if 'Premium' in n else ''), nome=n) for n in nomes]
        page.evaluate("(m) => window.postMessage(m, '*')", dict(ldQualidade=True, video=video, pedida=escolha, atual=atual or (nomes[0] if nomes else ''), lista=lista))
        time.sleep(0.15)

    def foto(nome):
        # alinhamento: colunas iguais, nada cortado e nada fora do quadro (lições 2 e 8)
        ruins = page.evaluate("""() => { const q = document.querySelector('#grupo-qualidade').getBoundingClientRect();
          return [...document.querySelectorAll('#linha-qualidade .chip')].filter((b) => { const r = b.getBoundingClientRect();
            return b.scrollWidth > b.clientWidth || r.right > q.right + 0.5 || r.height !== 40; }).map((b) => b.textContent); }""")
        assert not ruins, (nome, ruins)
        time.sleep(0.5)
        page.screenshot(path=os.path.join(CAPTURAS, f'29-qualidade-{nome}.png'))

    todas = ['2160p60', '1440p60', '1080p60', '720p60', '480p', '360p', '240p', '144p']
    abrir(ID)
    page.click('#btn-ajustes')
    expect(page.locator('#espera-qualidade')).to_be_visible()  # a lista ainda não chegou
    expect(page.locator('#dica-qualidade')).to_be_hidden()
    assert chips.count() == 0 or not page.locator('#linha-qualidade').is_visible()
    avisar(todas, video='OUTROVIDEO0')  # aviso de outro vídeo não vale
    expect(page.locator('#espera-qualidade')).to_be_visible()
    avisar(todas)
    expect(page.locator('#espera-qualidade')).to_be_hidden()
    assert chips.all_text_contents() == ['Automático'] + todas
    assert marcadas() == ['2160p60']
    # quadro próprio, o primeiro dos Ajustes, logo acima do Controles
    assert page.evaluate("""() => { const g = document.querySelector('#grupo-qualidade');
      return g === document.querySelector('#painel-ajustes .grupo') &&
        g.querySelector('h3').textContent === 'Qualidade de imagem' &&
        g.nextElementSibling.querySelector('h3').textContent === 'Controles' &&
        !g.nextElementSibling.contains(document.querySelector('#linha-qualidade')); }""")
    foto('melhor')
    # trocar: marca na hora, pede ao gancho, e um aviso atrasado com a escolha antiga não desfaz
    page.locator('[data-qualidade="hd720"]').tap()
    assert marcadas() == ['720p60'] and pedida() == 'hd720'
    avisar(todas)
    assert marcadas() == ['720p60']
    avisar(todas, 'hd720', '720p60')
    avisar([])  # anúncio: a lista fica
    assert chips.count() == 9
    # automático mostra a resolução do momento
    page.locator('[data-qualidade="auto"]').tap()
    assert pedida() == 'auto'
    avisar(todas, 'auto', '1080p60')
    assert marcadas() == ['Automático (1080p)']
    foto('automatico')
    # player recriado (o gancho novo começa na melhor): recebe a escolha que valia
    page.evaluate('window.__ld.S.player.qualidadePedida = null')
    avisar([], 'melhor', video='')
    assert pedida() == 'auto'
    # nomes compridos e lista curta
    avisar(['2160p60 HDR', '1440p60 HDR', '1080p Premium', '1080p60 HDR', '720p60 HDR', '480p60 HDR', '360p60 HDR', '240p60 HDR', '144p60 HDR'], 'auto', '1440p60 HDR')
    assert chips.count() == 10
    foto('nomes-longos')
    avisar(['240p', '144p'], 'auto', '240p')
    foto('lista-curta')
    # outro vídeo: de volta à melhor; e o mesmo vídeo, aberto de novo, também
    for v in (outro, ID):
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={v}')")
        esperar(lambda: page.evaluate('window.__ld.S.registro?.id') == v and estado(page) == 1, msg='outro vídeo')
        assert page.evaluate('window.__ld.S.qualidade.escolha') == 'melhor'
    # app antes do 48 e site: sem o bloco
    abrir(ID, 47)
    avisar(todas)
    page.click('#btn-ajustes')
    expect(page.locator('#linha-velocidade')).to_be_visible()
    expect(grupo).to_be_hidden()
    assert not erros, erros
    ctx.close()


@caso('30. Pesquisa nos comentários: leitura completa em partes, parar, continuar e ir a um comentário antigo (P44)')
def t_leitura_completa(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    time.sleep(0.5)
    TOTAL = 6746

    def abrir(apk):
        page.goto(base + f'?mock=1&app=android&apk={apk}')
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
        expect(page.locator('#tela-assistir')).to_be_visible()
        esperar(lambda: estado(page) == 1, msg='vídeo tocando')
        chamar('ldComentarios', dict(id=ID, pagina='', estado='ok', total=TOTAL, proxima='P2', comentarios=[com(9000 + i) for i in range(12)]))
        page.click('#btn-comentarios')
        page.click('#comentarios-lupa')

    chamar = lambda fn, d: page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    lidos = chave_parada(page)
    pedidos = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]
    pediu = lambda *p: esperar(lambda: page.wait_for_timeout(20) or p in lidos, msg=f'pedido {p} à API')
    com = lambda i, **k: dict(dict(id=f'c{i}', paiId='', autor=f'@pessoa{i}', texto=f'Comentário número {i} sobre gatos' + (' e foguete' if i % 1000 == 7 else ''), curtidas=i % 50), **k)

    def parte(de, ate, proxima):
        """Uma mensagem por página de 20, como o app; a 1ª de cada página tem uma resposta."""
        page.evaluate("""([id, total, lista, fim, ult]) => { for (let i = 0; i < lista.length; i += 21) window.ldComentariosTodos(JSON.stringify(
            { id, parte: true, total, comentarios: lista.slice(i, i + 21), proxima: i + 21 < lista.length ? 'yt:F' + i : ult })); }""",
            [ID, TOTAL, [x for i in range(de, ate) for x in ([com(i), dict(com(i), id=f'c{i}.r', paiId=f'c{i}', texto='Uma resposta')] if i % 20 == 0 else [com(i)])], ate, proxima])

    busca, linha = page.locator('#comentarios-busca-carregando'), page.locator('#comentarios-busca-estado')
    aviso, botao = page.locator('#comentarios-busca-aviso-texto'), page.locator('#comentarios-busca-aviso-botao')
    detalhe, parar = page.locator('#comentarios-busca-detalhe'), page.locator('#comentarios-busca-parar')

    def foto(nome):
        page.wait_for_timeout(500)
        assert page.evaluate("(() => { const r = document.querySelector('#comentarios-rolagem'); return r.scrollWidth <= r.clientWidth; })()"), 'algo passou da largura'
        page.screenshot(path=os.path.join(CAPTURAS, f'p44-{nome}-360.png'))

    abrir(49)
    pediu('videos', '')
    expect(detalhe).to_have_text('Lendo 6.746 comentários…')
    parte(0, 2000, 'yt:FICHA2000')
    expect(detalhe).to_have_text('Lendo comentários… 2.100 de 6.746')
    expect(parar).to_have_text('Parar')
    expect(aviso).to_be_hidden()
    expect(botao).to_be_hidden()
    foto('lendo')
    # Parar: fica com o que leu, sem dizer que leu tudo; parte atrasada não entra
    parar.click()
    expect(busca).to_be_hidden()
    expect(linha).to_have_text('Lidos 2.100 de 6.746 comentários. Pesquise uma palavra, frase ou assunto.')
    expect(botao).to_have_text('Continuar lendo')
    parte(2000, 2020, 'yt:ATRASADA')
    expect(linha).to_contain_text('Lidos 2.100 de')
    foto('parado')
    page.fill('#comentarios-busca-campo', 'foguete')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(page.locator('#comentarios-resultados > li')).to_have_count(2)
    expect(aviso).to_contain_text('Resultados só dos 2.100 lidos, de 6.746.')
    foto('parado-com-resultados')
    # Continuar: da mesma ficha, com a busca seguindo (P45); página repetida não duplica
    botao.click()
    pediu('commentThreads', 'FICHA2000')
    parte(1980, 4000, 'yt:FICHA4000')
    expect(detalhe).to_have_text('4 resultados · lidos 4.200 de 6.746')
    # A leitura falhou no meio: o motivo e o mesmo botão
    chamar('ldComentariosTodos', dict(id=ID, estado='erro', total=TOTAL, falhas=0, proxima='yt:FICHA4000'))
    expect(aviso).to_contain_text('A leitura falhou no meio. Dá para continuar de onde parou. Resultados só dos 4.200 lidos')
    expect(page.locator('#comentarios-resultados > li')).to_have_count(4)
    botao.click()
    pediu('commentThreads', 'FICHA4000')
    parte(4000, 6420, '')
    chamar('ldComentariosTodos', dict(id=ID, estado='ok', total=-1, falhas=0, proxima='', detalhe=''))
    expect(page.locator('#comentarios-resultados > li')).to_have_count(7)
    expect(botao).to_have_text('Configurar')  # sem chave da IA: só o aviso de sempre
    page.fill('#comentarios-busca-campo', '')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(linha).to_have_text('Lidos 6.741 comentários, todos os que o YouTube mostra (ele conta 6.746). Pesquise uma palavra, frase ou assunto.')
    foto('completo')
    # Ir a um comentário lá do fim: aba "Mais recentes", com a rolagem seguindo pelo que já foi lido
    page.fill('#comentarios-busca-campo', '6007')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(page.locator('#comentarios-resultados > li')).to_have_count(1)
    t0 = time.time()
    page.click('#comentarios-resultados > li')
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c6007"]')).to_be_in_viewport()
    print(f'     ir ao comentário 6007: {time.time() - t0:.1f} s')
    expect(page.locator('#comentarios-aba-recentes')).to_have_attribute('aria-selected', 'true')
    chamar('ldComentarios', dict(id=ID, pagina='', ordem='recentes', estado='ok', total=TOTAL, proxima='R2', comentarios=[com(i) for i in range(20)]))
    page.wait_for_timeout(1800)
    foto('comentario-antigo')
    ids = lambda: [int(x[1:]) for x in page.evaluate("[...document.querySelectorAll('#comentarios-lista-recentes > li')].map((e) => e.dataset.id)")]
    seguidos = lambda v: v == list(range(v[0], v[0] + len(v)))
    assert seguidos(ids()) and ids()[0] == 5987 and len(ids()) < 100, ids()
    # Para baixo e para cima a lista cresce na ordem, sem buraco, sem repetir e sem pedir ao YouTube
    antes = len(pedidos('comentarios'))
    for _ in range(3):
        page.evaluate("() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; }")
        page.wait_for_timeout(150)
    assert seguidos(ids()) and ids()[-1] >= 6080, ids()
    page.evaluate("() => { document.querySelector('#comentarios-rolagem').scrollTop = 300; }")
    pos = "() => document.querySelector('#comentarios-lista-recentes > li[data-id=c5990]').getBoundingClientRect().top"
    y = page.evaluate(pos)
    esperar(lambda: ids()[0] == 5967, msg='vieram os 20 anteriores')
    page.wait_for_timeout(200)
    assert abs(page.evaluate(pos) - y) < 3, (page.evaluate(pos), y)
    assert seguidos(ids()), ids()
    assert len(pedidos('comentarios')) == antes, 'pediu ao YouTube o que já estava lido'
    # Fim do que foi lido: não pede nada, porque a lista acabou
    for _ in range(30):
        page.evaluate("() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; }")
        page.wait_for_timeout(40)
    assert seguidos(ids()) and ids()[-1] == 6419 and len(pedidos('comentarios')) == antes, ids()[-1]
    # A pílula volta para os mais novos
    page.click('#comentarios-aba-recentes')
    esperar(lambda: ids()[0] == 0, msg='voltou ao mais novo')
    assert page.evaluate("document.querySelector('#comentarios-rolagem').scrollTop") == 0
    # Muitos resultados: aos poucos, com o número inteiro na linha
    page.click('#comentarios-lupa')
    page.fill('#comentarios-busca-campo', 'gatos')
    page.press('#comentarios-busca-campo', 'Enter')
    expect(linha).to_have_text('6.420 resultados')
    expect(page.locator('#comentarios-resultados > li')).to_have_count(100)
    page.evaluate("() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; }")
    expect(page.locator('#comentarios-resultados > li')).to_have_count(200)
    assert not pedidos('comentariosTodos'), 'leitura em lote pelo app'  # P52
    # App antes do 49: pede a versão nova, sem pedido em lote
    lidos.clear()
    abrir(48)
    expect(linha).to_have_text('Para pesquisar nos comentários, instale a versão nova do app.')
    foto('app-antigo')
    assert not pedidos('comentariosTodos') and not lidos, lidos
    # Falhou antes de ler qualquer coisa: dá para tentar de novo
    page.evaluate("new Promise((ok) => { const r = indexedDB.deleteDatabase('ld-leituras'); r.onsuccess = r.onerror = r.onblocked = ok; })")
    abrir(49)
    pediu('videos', '')
    chamar('ldComentariosTodos', dict(id=ID, estado='erro', total=-1, falhas=0, proxima=''))
    expect(aviso).to_have_text('Não foi possível ler os comentários para a busca.')
    expect(botao).to_have_text('Tentar de novo')
    lidos.clear()
    botao.click()
    pediu('videos', '')
    assert not erros, erros
    ctx.close()


@caso('31. Pesquisa nos comentários com a leitura no meio: resultados na hora, lista parada e a IA por partes (P45)')
def t_resultados_durante_a_leitura(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    time.sleep(0.5)
    TOTAL = 6748
    chave_parada(page)
    chamar = lambda fn, d: page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])
    # "casa" a cada 100; "lar" (só a IA liga a casa) a cada 1000; os mais antigos têm mais curtidas
    com = lambda i: dict(id=f'c{i}', paiId='', autor=f'@pessoa{i}', curtidas=i,
                         texto=f'Comentário {i} ' + ('sobre a casa' if i % 100 == 50 else 'sobre o meu lar' if i % 1000 == 7 else 'sobre o vídeo'))

    def abrir():
        page.goto(base + '?mock=1&app=android&apk=49')
        page.evaluate("new Promise((ok) => { const r = indexedDB.deleteDatabase('ld-leituras'); r.onsuccess = r.onerror = r.onblocked = ok; })")  # P47
        page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
        expect(page.locator('#tela-assistir')).to_be_visible()
        esperar(lambda: estado(page) == 1, msg='vídeo tocando')
        chamar('ldComentarios', dict(id=ID, pagina='', estado='ok', total=TOTAL, proxima='P2', comentarios=[com(9000 + i) for i in range(12)]))
        page.click('#btn-comentarios')
        page.click('#comentarios-lupa')

    def parte(de, ate):
        page.evaluate("""([id, total, lista]) => { for (let i = 0; i < lista.length; i += 20) window.ldComentariosTodos(JSON.stringify(
            { id, parte: true, total, comentarios: lista.slice(i, i + 20), proxima: 'yt:F' + lista[Math.min(i + 20, lista.length - 1)].id })); }""",
            [ID, TOTAL, [com(i) for i in range(de, ate)]])

    def buscar(texto):
        page.fill('#comentarios-busca-campo', texto)
        page.press('#comentarios-busca-campo', 'Enter')

    def foto(nome):
        page.wait_for_timeout(700)
        assert page.evaluate("(() => { const r = document.querySelector('#comentarios-rolagem'); return r.scrollWidth <= r.clientWidth; })()"), 'algo passou da largura'
        page.screenshot(path=os.path.join(CAPTURAS, f'p45-{nome}-360.png'))

    faixa, linha = page.locator('#comentarios-busca-carregando'), page.locator('#comentarios-busca-estado')
    detalhe, parar = page.locator('#comentarios-busca-detalhe'), page.locator('#comentarios-busca-parar')
    itens = page.locator('#comentarios-resultados > li')
    ids = lambda: [int(x) for x in page.evaluate("[...document.querySelectorAll('#comentarios-resultados .comentario-autor')].map((e) => e.textContent.replace('@pessoa', ''))")]
    rolar = lambda y: page.evaluate("(y) => { document.querySelector('#comentarios-rolagem').scrollTop = y; }", y)
    y_de = lambda i: page.evaluate("(a) => [...document.querySelectorAll('#comentarios-resultados .comentario-autor')].find((e) => e.textContent === a).getBoundingClientRect().top", f'@pessoa{i}')

    # Sem a IA. Buscar antes de chegar qualquer coisa; nada achado ainda não é "nenhum encontrado"
    abrir()
    buscar('casa')
    expect(detalhe).to_have_text('Lendo 6.748 comentários…')
    parte(0, 40)
    expect(detalhe).to_have_text('Nenhum resultado até agora · lidos 40 de 6.748')
    expect(linha).to_be_hidden()
    foto('nada-ainda')
    # Os achados aparecem com a leitura no meio, e os novos entram no fim
    parte(40, 1000)
    expect(detalhe).to_have_text('10 resultados · lidos 1.000 de 6.748')
    antes = ids()
    parte(1000, 2273)
    expect(detalhe).to_have_text('23 resultados · lidos 2.273 de 6.748')
    assert ids()[:10] == antes and len(ids()) == 23, ids()
    foto('com-resultados')
    # Rolando, a faixa segue no alto, e o que está na tela não se mexe
    rolar(700)
    page.wait_for_timeout(100)
    topo = page.evaluate("document.querySelector('#comentarios-busca-carregando').getBoundingClientRect().top - document.querySelector('#comentarios-rolagem').getBoundingClientRect().top")
    assert abs(topo) < 1.5, topo
    visto = ids()[10]
    y = y_de(visto)
    parte(2273, 3000)
    expect(itens).to_have_count(30)
    assert abs(y_de(visto) - y) < 1.5, (y_de(visto), y)
    foto('rolando')
    # Tocar num resultado com a leitura no meio: o comentário certo, e a aba cresce com o que chega
    page.locator('#comentarios-resultados > li', has_text='Comentário 2950 ').click()
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c2950"]')).to_be_in_viewport()
    page.wait_for_timeout(1800)
    for _ in range(4):  # até o fim do que já foi lido
        page.evaluate("() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; }")
        page.wait_for_timeout(100)
    parte(3000, 3040)
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c3000"]')).to_have_count(1)
    # De volta à lupa: a mesma busca, já com o que chegou; no fim da leitura, a ordem de sempre, sem perder o lugar
    parte(3040, 6748)
    page.click('#comentarios-lupa')
    expect(detalhe).to_have_text('67 resultados · lidos 6.748 de 6.748')
    expect(parar).to_be_hidden()
    rolar(1500)
    page.wait_for_timeout(100)
    visto = page.evaluate("() => { const f = document.querySelector('#comentarios-rolagem').getBoundingClientRect().top; const l = [...document.querySelectorAll('#comentarios-resultados > li')].find((e) => e.getBoundingClientRect().bottom > f); return Number(l.querySelector('.comentario-autor').textContent.replace('@pessoa', '')); }")
    y = y_de(visto)
    chamar('ldComentariosTodos', dict(id=ID, estado='ok', total=-1, falhas=0, proxima='', detalhe=''))
    expect(faixa).to_be_hidden()
    expect(linha).to_have_text('67 resultados')
    assert ids() == sorted(ids(), reverse=True), ids()
    assert abs(y_de(visto) - y) < 1.5, (y_de(visto), y)

    # Com a IA: um lote de 200 assim que enche; a sobra só ao parar; ao continuar, nada vai de novo
    page.evaluate("localStorage.setItem('ld.chaveGemini', JSON.stringify({ chave: 'AIzaTeste', ok: true, testadaEm: 1 }))")
    vistos = []

    def gemini(route):
        texto = json.dumps(json.loads(route.request.post_data), ensure_ascii=False)
        achados = []
        for n, i, resto in re.findall(r'\[(\d+)\] Comentário (\d+) ([^\[\\]*)', texto):
            vistos.append(int(i))
            if 'lar' in resto.split():
                achados.append(dict(n=int(n), trecho='sobre o meu lar', tipo='relacionado', nota=3))
        route.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'},
                      body=json.dumps(dict(steps=[dict(type='model_output', content=[dict(type='text', text=json.dumps(dict(achados=achados)))])])))

    def ia_viu(n, msg):
        esperar(lambda: page.wait_for_timeout(20) or len(vistos) >= n, msg=msg)  # os pedidos são atendidos na espera do Playwright
        page.wait_for_timeout(150)
        assert len(vistos) == n, (msg, len(vistos))

    page.route('https://generativelanguage.googleapis.com/**', gemini)
    abrir()
    parte(0, 1100)
    buscar('casa')
    ia_viu(1000, 'cinco lotes cheios')
    expect(detalhe).to_have_text('12 resultados · lidos 1.100 de 6.748')  # 11 pela palavra e 1 pela IA
    parte(1100, 1250)
    ia_viu(1200, 'mais um lote')
    parar.click()
    ia_viu(1250, 'a sobra')
    expect(faixa).to_be_hidden()
    page.click('#comentarios-busca-aviso-botao')
    parte(1250, 1500)
    ia_viu(1450, 'seguiu de onde a IA parou')
    chamar('ldComentariosTodos', dict(id=ID, estado='ok', total=1500, falhas=0, proxima='', detalhe=''))
    ia_viu(1500, 'a sobra do fim')
    assert sorted(vistos) == list(range(1500)), 'comentário repetido ou pulado na IA'
    expect(faixa).to_be_hidden()
    expect(linha).to_have_text('17 resultados')
    foto('fim-com-ia')
    # Busca nova no meio dos pedidos: os achados da antiga não entram
    buscar('casa')
    buscar('foguete')
    expect(linha).to_have_text('2 resultados')  # só os dois da IA de mentira, que responde o mesmo a qualquer busca
    assert sorted(ids()) == [7, 1007], ids()
    assert not erros, erros
    ctx.close()


def chave_parada(page):
    """Chave do YouTube aceita, com a API sem responder: quem entrega as partes é o teste. Devolve os pedidos [(recurso, ficha)]."""
    page.evaluate("localStorage.setItem('ld.chaveYoutube', JSON.stringify({ chave: 'K', ok: true, testadaEm: '' }))")
    lidos = []

    def api(route):
        if route.request.method == 'OPTIONS':
            route.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'})
            return
        u = urlparse(route.request.url)
        lidos.append((u.path.split('/')[-1], parse_qs(u.query).get('pageToken', [''])[0]))

    page.route('https://youtube.googleapis.com/**', api)
    return lidos


def abrir_para_comentarios(browser, base, en, pt):
    """Página no papel do app 49, com o vídeo já na biblioteca. Devolve (ctx, page, erros)."""
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(base + '?mock=1')
    page.fill('#campo-link', f'https://youtu.be/{ID}')
    page.set_input_files('#arq-estudo', [en, pt])
    page.click('#btn-abrir')
    expect(page.locator('#tela-assistir')).to_be_visible()
    time.sleep(0.5)
    return ctx, page, erros


def abrir_lupa(page, base, total, extra=''):
    page.goto(base + '?mock=1&app=android&apk=49' + extra)
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-assistir')).to_be_visible()
    esperar(lambda: estado(page) == 1, msg='vídeo tocando')
    chamar_pagina(page, 'ldComentarios', dict(id=ID, pagina='', estado='ok', total=total, proxima='P2', comentarios=[]))
    page.click('#btn-comentarios')
    page.click('#comentarios-lupa')


def chamar_pagina(page, fn, d):
    page.evaluate('([f, j]) => window[f](j)', [fn, json.dumps(d)])


def foto_comentarios(page, nome):
    page.wait_for_timeout(700)
    assert page.evaluate("(() => { const r = document.querySelector('#comentarios-rolagem'); return r.scrollWidth <= r.clientWidth; })()"), 'algo passou da largura'
    page.screenshot(path=os.path.join(CAPTURAS, f'{nome}-360.png'))


@caso('32. Pesquisa com a IA: os parentes da palavra primeiro, andamento na tela e pausa do limite por minuto (P46)')
def t_ia_por_onde_interessa(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    page.evaluate("localStorage.setItem('ld.chaveGemini', JSON.stringify({ chave: 'AIzaTeste', ok: true, testadaEm: 1 }))")
    N = 3747
    com = lambda i: dict(id=f'c{i}', paiId='', autor=f'@pessoa{i}', curtidas=0, texto=f'Comentário {i} ' + ('sobre um caçador antigo' if i in (3100, 3500) else 'sobre o vídeo'))
    lotes, termos, presos = [], [], []

    def responder(route, d):
        route.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'},
                      body=json.dumps(dict(steps=[dict(type='model_output', content=[dict(type='text', text=json.dumps(d))])])))

    def gemini(route):
        corpo = json.dumps(json.loads(route.request.post_data), ensure_ascii=False)
        if 'VIDEO TITLE' in corpo and 'COMMENTS:' not in corpo:
            termos.append(corpo)
            return responder(route, dict(termos=['hunting', 'caçador']))
        lote = [(int(n), int(i), r) for n, i, r in re.findall(r'\[(\d+)\] Comentário (\d+) ([^\[\\]*)', corpo)]
        lotes.append([i for _, i, _ in lote])
        presos.append((route, dict(achados=[dict(n=n, trecho='sobre um caçador antigo', tipo='relacionado', nota=3) for n, _, r in lote if 'caçador' in r])))

    def soltar():
        while presos:
            responder(*presos.pop(0))
            page.wait_for_timeout(30)

    page.route('https://generativelanguage.googleapis.com/**', gemini)
    lidos = chave_parada(page)
    abrir_lupa(page, base, 6762, '&iaMinuto=6')
    esperar(lambda: page.wait_for_timeout(20) or lidos, msg='pediu a leitura')
    chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, parte=True, total=6762, comentarios=[com(i) for i in range(N)], proxima='yt:F'))
    page.click('#comentarios-busca-parar')
    page.fill('#comentarios-busca-campo', 'Hunter')
    page.press('#comentarios-busca-campo', 'Enter')
    detalhe, itens = page.locator('#comentarios-busca-detalhe'), page.locator('#comentarios-resultados > li')
    expect(detalhe).to_have_text('Nenhum comentário com “Hunter”. A IA procura os relacionados: 0 de 3.747…')
    foto_comentarios(page, 'p46-sem-igual')
    esperar(lambda: page.wait_for_timeout(20) or (len(termos) == 1 and len(presos) == 2), msg='parentes e dois lotes')
    assert 'QUERY: Hunter' in termos[0]
    soltar()
    # O 3º pedido já leva os parentes, que estavam no fim da fila de 19
    esperar(lambda: page.wait_for_timeout(20) or len(lotes) >= 3, msg='o lote dos parentes')
    assert sorted(lotes[2]) == [3100, 3500], lotes[2][:5]
    page.wait_for_timeout(200)
    soltar()
    expect(itens).to_have_count(2)
    expect(detalhe).to_contain_text('2 resultados · IA')
    # 6 pedidos no minuto (1 dos parentes): o 7º espera, e a tela diz que é pausa
    esperar(lambda: soltar() or page.wait_for_timeout(50) or 'em pausa' in detalhe.inner_text(), msg='pausa do limite por minuto')
    assert len(lotes) == 5, len(lotes)
    assert page.locator('#comentarios-busca-carregando').bounding_box()['height'] < 60, 'a faixa passou de uma linha'
    foto_comentarios(page, 'p46-pausa')
    # Sem o limite no caminho, todos passam pela IA uma vez só
    lotes.clear()
    abrir_lupa(page, base, 6762)
    page.click('#comentarios-busca-aviso-botao') if page.locator('#comentarios-busca-aviso-botao').is_visible() else None
    page.fill('#comentarios-busca-campo', 'Hunter')
    page.press('#comentarios-busca-campo', 'Enter')
    esperar(lambda: page.wait_for_timeout(20) or len(termos) == 2, msg='parentes de novo')
    chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, estado='ok', total=N, falhas=0, proxima='', detalhe=''))
    esperar(lambda: soltar() or page.wait_for_timeout(30) or page.locator('#comentarios-busca-carregando').is_hidden(), msg='a IA acabou')
    vistos = [i for l in lotes for i in l]
    assert sorted(vistos) == list(range(N)), (len(vistos), 'comentário repetido ou pulado na IA')
    expect(page.locator('#comentarios-busca-estado')).to_have_text('2 resultados')
    assert not erros, erros
    ctx.close()


@caso('33. Leitura guardada no celular: continuar, ficha vencida e buscar novos (P47)')
def t_leitura_guardada(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    com = lambda i: dict(id=f'c{i}', paiId='', autor=f'@pessoa{i}', curtidas=0, texto=f'Comentário {i} sobre ' + ('gatos' if i % 100 == 0 else 'o vídeo'))
    lidos = chave_parada(page)

    def pediu(*p):
        esperar(lambda: page.wait_for_timeout(20) or p in lidos, msg=f'pedido {p} à API')
        lidos.clear()

    parte = lambda ids, proxima, total=3000: chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, parte=True, total=total, comentarios=[com(i) for i in ids], proxima=proxima))
    fim = lambda estado_, proxima='': chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, estado=estado_, total=-1, falhas=0, proxima=proxima, detalhe=''))
    aviso, botao = page.locator('#comentarios-busca-aviso-texto'), page.locator('#comentarios-busca-aviso-botao')
    linha, itens = page.locator('#comentarios-busca-estado'), page.locator('#comentarios-resultados > li')

    def buscar(texto):
        page.fill('#comentarios-busca-campo', texto)
        page.press('#comentarios-busca-campo', 'Enter')

    # Leitura no meio e o vídeo reaberto: o que foi lido já está lá, e a leitura segue da ficha
    abrir_lupa(page, base, 3000)
    pediu('videos', '')
    parte(range(0, 700), 'yt:F700')
    buscar('gatos')
    expect(itens).to_have_count(7)
    parte(range(700, 1200), 'yt:F1200')
    fim('erro', 'yt:F1200')
    page.wait_for_timeout(300)
    abrir_lupa(page, base, 3000)
    pediu('commentThreads', 'F1200')
    buscar('gatos')
    expect(itens).to_have_count(12)
    # A ficha venceu: lê do começo, sem repetir
    fim('erro', 'yt:F1200')
    pediu('videos', '')
    parte(range(0, 1500), 'yt:G1')
    parte(range(1500, 3000), '')
    fim('ok')
    expect(itens).to_have_count(30)
    # Completa e guardada: na hora, sem pedir nada ao YouTube
    page.wait_for_timeout(300)
    page.evaluate("""new Promise((ok) => { const r = indexedDB.open('ld-leituras', 1); r.onsuccess = () => { const t = r.result.transaction('leituras', 'readwrite'); const s = t.objectStore('leituras');
        const g = s.getAll(); g.onsuccess = () => s.put({ ...g.result[0], em: Date.now() - 3 * 3600000 }); t.oncomplete = () => { r.result.close(); ok(); }; }; })""")
    abrir_lupa(page, base, 3000)
    expect(linha).to_contain_text('Todos os 3.000 comentários lidos')
    page.wait_for_timeout(200)
    assert not lidos, lidos
    expect(aviso).to_have_text('Comentários lidos há 3 h.')
    expect(botao).to_have_text('Buscar novos')
    foto_comentarios(page, 'p47-guardada')
    # Buscar novos: o fixado (já conhecido) vem primeiro e não engana; para ao chegar aos conhecidos
    botao.click()
    pediu('videos', '')
    parte([50, *range(9000, 9019)], 'yt:N1', 3021)
    expect(page.locator('#comentarios-busca-carregando')).to_be_visible()
    parte([9100, 9101, *range(0, 18)], 'yt:N2', 3021)
    expect(linha).to_contain_text('Todos os 3.021 comentários lidos')
    buscar('gatos')
    expect(itens).to_have_count(32)  # 9000 e 9100 são dos novos
    page.locator('#comentarios-resultados > li', has_text='@pessoa1300').click()
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c1300"]')).to_be_in_viewport()
    # E os novos também ficaram guardados
    page.wait_for_timeout(300)
    abrir_lupa(page, base, 3021)
    expect(linha).to_contain_text('Todos os 3.021 comentários lidos')
    page.wait_for_timeout(200)
    assert not lidos and not erros, (lidos, erros)
    ctx.close()


@caso('34. Chave do YouTube nos Ajustes: tutorial, colar, erros do Google, teste e a chave do Tradutor intacta (P48)')
def t_chave_youtube(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    vistos, modo = [], {'erro': None}
    conversa = lambda i, n=0: dict(id=f'c{i}', snippet=dict(totalReplyCount=n, topLevelComment=dict(id=f'c{i}', snippet=dict(textOriginal='Hunter' if i % 40 == 0 else f'tanque {i}'))))

    def api(route):
        q = parse_qs(urlparse(route.request.url).query)
        vistos.append((urlparse(route.request.url).path.split('/')[-1], q, route.request.headers.get('x-goog-api-key')))
        cab = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
        if route.request.method == 'OPTIONS':
            route.fulfill(status=200, headers=cab)
            return
        if modo['erro']:
            status, velho, novo = modo['erro']
            corpo = {'error': {'code': status, 'message': 'x', 'errors': [{'reason': velho}], 'details': [{'reason': novo}]}}
            route.fulfill(status=status, headers=cab, content_type='application/json', body=json.dumps(corpo))
            return
        if vistos[-1][0] == 'videos':
            corpo = {'items': [{'statistics': {'commentCount': '120'}}]}
        elif 'searchTerms' in q:
            corpo = {'items': [{'id': f'c{i}'} for i in range(0, 120, 40)] if q['searchTerms'] == ['hunter'] else []}
        else:
            de = int(q.get('pageToken', ['0'])[0])
            corpo = {'items': [conversa(i) for i in range(de, min(de + 100, 120))], **({'nextPageToken': '100'} if de == 0 else {})}
        route.fulfill(status=200, headers=cab, content_type='application/json', body=json.dumps(corpo))

    page.route('https://youtube.googleapis.com/**', api)
    # No site (sem app) não há comentários: o cartão não aparece
    page.evaluate("localStorage.setItem('ld.chaveGemini', JSON.stringify({chave: 'GEMINI', ok: true, testadaEm: ''}))")
    page.click('#btn-ajustes')
    expect(page.locator('#painel-ajustes .cartao-ia').first).to_be_visible()
    expect(page.locator('.cartao-youtube')).to_be_hidden()

    page.goto(base + '?mock=1&app=android&apk=49')
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-assistir')).to_be_visible()
    esperar(lambda: estado(page) == 1, msg='vídeo tocando')
    page.click('#btn-ajustes')
    cartao = page.locator('.cartao-youtube')
    expect(cartao.locator('.pm-estado')).to_have_text('Indisponível')
    expect(page.locator('#painel-ajustes .cartao-ia:not(.cartao-youtube) .pm-estado')).to_have_text('Pronto')
    cartao.scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(CAPTURAS, 'p48-ajustes.png'))
    # Tutorial próprio; o voltar do Android fecha só ele
    cartao.locator('.ia-como').click()
    tutorial = page.locator('#tela-tutorial-yt')
    expect(tutorial).to_be_visible()
    expect(page.locator('#tela-tutorial-ia')).to_be_hidden()
    page.wait_for_timeout(500)  # fim da animação e da rolagem
    page.screenshot(path=os.path.join(CAPTURAS, 'p48-tutorial-1.png'))
    assert page.evaluate("(() => { const c = document.querySelector('#tela-tutorial-yt .dialogo-caixa'); return c.scrollWidth <= c.clientWidth; })()"), 'tutorial passa da largura'
    page.locator('#tutorial-yt-fechar').scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(CAPTURAS, 'p48-tutorial-2.png'))
    assert page.evaluate('window.ldVoltar()') == 'ok'
    expect(tutorial).to_be_hidden()
    expect(page.locator('#painel-ajustes')).to_be_visible()
    # Janela: a chave do Tradutor não aparece aqui
    cartao.locator('.ia-inserir').click()
    campo, resultado = page.locator('#chave-ia-campo'), page.locator('#chave-ia-resultado')
    expect(page.locator('#chave-ia-titulo')).to_have_text('Chave do YouTube')
    expect(campo).to_have_value('')
    campo.fill('CHAVE-YT')
    for erro, texto in [((400, 'badRequest', 'API_KEY_INVALID'), 'não reconheceu esta chave'),
                        ((403, 'accessNotConfigured', 'SERVICE_DISABLED'), 'falta ativar a “YouTube Data API v3”'),
                        ((403, 'forbidden', 'API_KEY_SERVICE_BLOCKED'), 'não vale para o YouTube')]:
        modo['erro'] = erro
        page.click('#chave-ia-salvar')
        expect(resultado).to_contain_text(texto)
    page.screenshot(path=os.path.join(CAPTURAS, 'p48-erro.png'))
    assert page.evaluate("localStorage.getItem('ld.chaveYoutube')") is None
    modo['erro'] = None
    page.click('#chave-ia-salvar')
    expect(resultado).to_have_text('✓ Chave funcionando. Pronto!')
    assert all('CHAVE-YT' not in str(q) for _, q, _ in vistos) and vistos[-1][2] == 'CHAVE-YT', vistos[-1]
    expect(cartao.locator('.pm-estado')).to_have_text('Pronto')
    expect(cartao.locator('.pm-texto')).to_contain_text('lê o vídeo inteiro por esta chave')
    page.click('#chave-ia-fechar')
    # A do Tradutor continua igual, na mesma janela
    page.locator('#painel-ajustes .cartao-ia:not(.cartao-youtube) .ia-inserir').click()
    expect(page.locator('#chave-ia-titulo')).to_have_text('Chave do Tradutor com IA')
    expect(campo).to_have_value('GEMINI')
    page.click('#chave-ia-como')
    expect(page.locator('#tela-tutorial-ia')).to_be_visible()
    page.click('#tutorial-ia-fechar')
    page.click('#chave-ia-fechar')
    # Apagar só a do YouTube
    cartao.locator('.ia-inserir').click()
    expect(campo).to_have_value('CHAVE-YT')
    page.click('#chave-ia-apagar')
    page.click('#dialogo-ok')
    expect(cartao.locator('.pm-estado')).to_have_text('Indisponível')
    assert 'GEMINI' in page.evaluate("localStorage.getItem('ld.chaveGemini')")
    assert not erros, erros
    ctx.close()


@caso('35. Leitura só pela chave do YouTube: inteira, respostas, cota no meio, chave recusada ou nenhuma, e aviso da IA (P49, P52)')
def t_leitura_pela_chave(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    N, vistos, modo = 2400, [], {'falha': None, 'segurar': None, 'novos': 0}
    data = lambda k: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(1766000000 - k * 60))
    com = lambda id_, texto, k: dict(id=id_, snippet=dict(textOriginal=texto, authorDisplayName=f'@p{id_}', likeCount=k % 7, publishedAt=data(k)))
    texto = lambda i: f'Comentário {i} sobre ' + ('gatos' if i % 100 == 0 else 'o vídeo')
    cab = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}

    def conversa(i):  # a c1200 tem 7 respostas; a conversa só traz 5
        n = 7 if i == 1200 else 0
        r = [com(f'c{i}.r{k}', 'resposta com zebra' if k == 6 else 'resposta', i) for k in range(n)]
        return r, dict(id=f'c{i}', snippet=dict(totalReplyCount=n, topLevelComment=com(f'c{i}', texto(i), i)), **({'replies': dict(comments=r[:5])} if n else {}))

    def api(route):
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=200, headers=cab)
        u = urlparse(route.request.url)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        recurso = u.path.split('/')[-1]
        vistos.append((recurso, q.get('pageToken', '')))
        if modo['falha'] and modo['falha'](recurso, q):
            return route.fulfill(status=403, headers=cab, content_type='application/json', body=json.dumps({'error': {'errors': [{'reason': modo['motivo']}]}}))
        if recurso == 'videos':
            corpo = {'items': [{'statistics': {'commentCount': str(N + 7 + modo['novos'])}}]}
        elif recurso == 'comments':
            corpo = {'items': conversa(int(q['parentId'][1:]))[0]}
        else:
            de = int(q.get('pageToken', 0))
            ordem = [*range(9000, 9000 + modo['novos']), *range(N)]
            corpo = {'items': [conversa(i)[1] for i in ordem[de:de + 100]], **({'nextPageToken': str(de + 100)} if de + 100 < len(ordem) else {})}
        route.fulfill(status=200, headers=cab, content_type='application/json', body=json.dumps(corpo))

    page.route('https://youtube.googleapis.com/**', api)
    pedidos = lambda: [m for m in page.evaluate('window.__msgs') if m.get('acao') == 'comentariosTodos']
    aviso, botao = page.locator('#comentarios-busca-aviso-texto'), page.locator('#comentarios-busca-aviso-botao')
    linha, itens = page.locator('#comentarios-busca-estado'), page.locator('#comentarios-resultados > li')
    por_chave = lambda ok=True: page.evaluate("(ok) => localStorage.setItem('ld.chaveYoutube', JSON.stringify({ chave: 'K', ok, testadaEm: '' }))", ok)
    limpar = lambda: page.evaluate("new Promise((ok) => { const r = indexedDB.deleteDatabase('ld-leituras'); r.onsuccess = r.onerror = r.onblocked = ok; })")

    def buscar(t):
        page.fill('#comentarios-busca-campo', t)
        page.press('#comentarios-busca-campo', 'Enter')

    # Pela chave, lê tudo direto
    por_chave()
    abrir_lupa(page, base, N)
    expect(linha).to_contain_text('Todos os 2.407 comentários lidos', timeout=15000)
    assert not pedidos(), pedidos()
    assert len(vistos) == 26, len(vistos)  # número do vídeo, 24 páginas e as respostas da c1200
    buscar('gatos')
    expect(itens).to_have_count(24)
    expect(aviso).to_contain_text('Busca simples')
    foto_comentarios(page, 'p49-lido')
    # Resultado que é uma resposta: abre a conversa, com as respostas do lote, sem pedir nada ao app
    buscar('zebra')
    expect(itens).to_have_count(1)
    itens.first.click()
    achada = page.locator('#comentarios-lista-recentes li[data-id="c1200.r6"]')
    expect(achada).to_be_in_viewport()
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c1200"] .comentario-respostas > li')).to_have_count(7)
    foto_comentarios(page, 'p49-resposta')
    ver = page.locator('#comentarios-lista-recentes > li[data-id="c1200"] .comentario-ver-respostas')
    ver.click()
    expect(achada).to_be_hidden()
    ver.click()
    expect(achada).to_be_visible()
    # Conversa aberta pelo botão, sem vir de um resultado
    page.click('#comentarios-lupa')
    buscar('Comentário 1201 ')
    itens.first.click()
    # Guardada: na hora, sem pedido; "Buscar novos" também vai pela chave e para nos conhecidos
    page.wait_for_timeout(300)
    page.evaluate("""new Promise((ok) => { const r = indexedDB.open('ld-leituras', 1); r.onsuccess = () => { const t = r.result.transaction('leituras', 'readwrite'); const s = t.objectStore('leituras');
        const g = s.getAll(); g.onsuccess = () => s.put({ ...g.result[0], em: Date.now() - 3 * 3600000 }); t.oncomplete = () => { r.result.close(); ok(); }; }; })""")
    vistos.clear()
    modo['novos'] = 30
    abrir_lupa(page, base, N)
    expect(botao).to_have_text('Buscar novos')
    assert not vistos, vistos
    botao.click()
    expect(linha).to_contain_text('Todos os 2.437 comentários lidos')
    assert [r for r, _ in vistos] == ['videos', 'commentThreads'] and not pedidos(), (vistos, pedidos())
    modo['novos'] = 0
    # Cota acabou no meio: para, diz o motivo e não perde o que leu; a IA sem chave aparece junto
    limpar()
    modo.update(falha=lambda r, q: q.get('pageToken') == '1000', motivo='quotaExceeded')
    abrir_lupa(page, base, N)
    buscar('gatos')
    expect(aviso).to_contain_text(re.compile(r'A cota grátis de hoje da chave do YouTube acabou; ela volta (amanhã )?às \d\d:\d\d\. Resultados só dos 1\.000 lidos, de 2\.407\. Busca simples'), timeout=15000)
    expect(botao).to_have_text('Configurar')
    expect(itens).to_have_count(10)
    assert not pedidos(), pedidos()
    foto_comentarios(page, 'p49-cota-no-meio')
    # A cota voltou: continua da página que faltou
    modo['falha'] = None
    page.wait_for_timeout(300)
    vistos.clear()
    abrir_lupa(page, base, N)
    expect(linha).to_contain_text('Todos os 2.407 comentários lidos', timeout=15000)
    assert vistos[0] == ('commentThreads', '1000'), vistos[0]
    # Cota acabada desde o começo, com uma leitura antiga do app pela metade: a pesquisa vale nela, e nada vai pelo app
    limpar()
    page.evaluate("""([id, lista]) => new Promise((ok) => { const r = indexedDB.open('ld-leituras', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('leituras', { keyPath: 'id' });
        r.onsuccess = () => { const t = r.result.transaction('leituras', 'readwrite');
          t.objectStore('leituras').put({ id, em: Date.now(), total: 2407, completo: false, proxima: 'FAPP', falhas: 0, lista });
          t.oncomplete = () => { r.result.close(); ok(); }; }; })""", [ID, [dict(id=f'c{i}', paiId='', autor='@a', curtidas=0, texto=texto(i)) for i in range(300)]])
    modo['falha'] = lambda r, q: True
    abrir_lupa(page, base, N)
    buscar('gatos')
    expect(aviso).to_contain_text(re.compile(r'acabou; ela volta (amanhã )?às \d\d:\d\d\. Resultados só dos 300 lidos, de 2\.407\. Busca simples'), timeout=15000)
    expect(itens).to_have_count(3)
    foto_comentarios(page, 'p52-cota')
    # Sem nada lido: só o motivo, sem botão que não resolve
    limpar()
    abrir_lupa(page, base, N)
    expect(aviso).to_have_text(re.compile(r'^A cota grátis de hoje da chave do YouTube acabou; ela volta (amanhã )?às \d\d:\d\d\.$'), timeout=15000)
    expect(botao).to_be_hidden()
    # Chave recusada: o cartão volta a "Indisponível", e o botão abre a janela dela; aceita ali, a leitura começa
    modo['motivo'] = 'keyInvalid'
    por_chave()
    abrir_lupa(page, base, N)
    expect(aviso).to_have_text('O Google não está aceitando a chave do YouTube.', timeout=15000)
    expect(botao).to_have_text('Conferir a chave')
    foto_comentarios(page, 'p52-chave-recusada')
    assert page.evaluate("JSON.parse(localStorage.getItem('ld.chaveYoutube')).ok") is False
    modo['falha'] = None
    buscar('gatos')
    botao.click()
    expect(page.locator('#chave-ia-titulo')).to_have_text('Chave do YouTube')
    page.fill('#chave-ia-campo', 'BOA')
    page.click('#chave-ia-salvar')
    expect(page.locator('#chave-ia-resultado')).to_contain_text('Chave funcionando')
    page.click('#chave-ia-fechar')
    expect(itens).to_have_count(24, timeout=15000)
    # Sem chave nenhuma: o convite, e nenhum pedido
    limpar()
    page.evaluate("localStorage.removeItem('ld.chaveYoutube')")
    vistos.clear()
    abrir_lupa(page, base, N)
    expect(aviso).to_have_text('Para pesquisar, o app lê todos os comentários do vídeo com uma chave grátis do YouTube, configurada uma vez só.')
    expect(botao).to_have_text('Configurar')
    buscar('gatos')
    expect(botao).to_have_text('Configurar')
    page.wait_for_timeout(300)
    foto_comentarios(page, 'p52-sem-chave')
    assert not vistos and not pedidos(), (vistos, pedidos())
    # Falha da internet no meio, com a aba "Mais recentes" no fim do que foi lido: sem laço de pedidos
    limpar()
    por_chave()
    modo['falha'] = None
    page.unroute('https://youtube.googleapis.com/**')
    page.route('https://youtube.googleapis.com/**', lambda r: r.abort() if 'pageToken=100' in r.request.url else api(r))
    abrir_lupa(page, base, N)
    expect(botao).to_have_text('Continuar lendo', timeout=15000)
    buscar('Comentário 99 ')
    itens.first.click()
    page.wait_for_timeout(800)
    page.evaluate("(() => { const r = document.querySelector('#comentarios-rolagem'); r.scrollTop = r.scrollHeight; })()")
    expect(page.locator('#comentarios-tentar')).to_be_visible()
    vistos.clear()
    page.wait_for_timeout(1500)
    assert not vistos, vistos
    page.unroute('https://youtube.googleapis.com/**')
    page.route('https://youtube.googleapis.com/**', api)
    page.click('#comentarios-tentar')
    expect(page.locator('#comentarios-lista-recentes > li[data-id="c105"]')).to_be_attached(timeout=15000)
    assert not pedidos() and not erros, (pedidos(), erros)
    ctx.close()


@caso('36. Pesquisa por palavra inteira: "Hate" não traz "whatever", e "hated" fica depois dos iguais (P50)')
def t_palavra_inteira(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    textos = [
        'you are basically an AI yourself. Parroting whatever you heard from TV',
        'I hated every minute of it',
        'We need to let China do whatever they will do with Taiwan',
        'Hate the CCP but Taiwan is China',
        'whatever, haters gonna hate',
        'I care about it, carry on',
        'Two cars and a scar',
    ]
    com = [dict(id=f'c{i}', paiId='', autor=f'@pessoa{i}', curtidas=0, texto=t) for i, t in enumerate(textos)]
    chave_parada(page)
    abrir_lupa(page, base, len(com))
    chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, parte=True, total=len(com), proxima='', comentarios=com))
    chamar_pagina(page, 'ldComentariosTodos', dict(id=ID, estado='ok', total=-1, falhas=0, proxima=''))
    itens = page.locator('#comentarios-resultados > li')

    def procurar(t):
        page.fill('#comentarios-busca-campo', t)
        page.press('#comentarios-busca-campo', 'Enter')

    marcados = lambda: page.evaluate("[...document.querySelectorAll('#comentarios-resultados mark')].map((m) => m.textContent)")
    procurar('Hate')
    expect(itens).to_have_count(3)
    assert [x.split('@pessoa')[1][0] for x in itens.all_inner_texts()] == ['3', '4', '1'], itens.all_inner_texts()
    assert marcados() == ['Hate', 'hate', 'hate', 'hate'], marcados()  # o "whatever" do comentário 4 fica sem destaque
    foto_comentarios(page, 'p50-hate')
    procurar('car')
    expect(itens).to_have_count(1)
    assert marcados() == ['car'], marcados()
    procurar('ever')
    expect(itens).to_have_count(1)  # "every"
    assert not erros, erros
    ctx.close()


@caso('37. O YouTube recusa a internet: aviso com o motivo, sem insistir, e "Tentar de novo" (P52)')
def t_recusa_do_youtube(browser, base, en, pt):
    os.makedirs(CAPTURAS, exist_ok=True)
    ctx, page, erros = abrir_para_comentarios(browser, base, en, pt)
    janela, titulo, corpo = page.locator('#tela-carregando'), page.locator('#carregando-titulo'), page.locator('#carregando-texto')
    pedidos = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]
    diag = lambda: page.evaluate('window.__ld.textoDiagnostico()')

    def abrir(video, recusa=True, p=page):
        p.goto(base + '?mock=1&app=android&apk=49' + ('&mockRecusa=1' if recusa else ''))
        p.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={video}')")
        expect(p.locator('#tela-assistir')).to_be_visible()

    canal = lambda video, estado_, detalhe='': chamar_pagina(page, 'ldCanal', dict(video=video, estado=estado_, nome='Canal' if estado_ == 'ok' else '', detalhe=detalhe))
    SORRY = 'HTTP 403: <html><head><title>Sorry...</title>'

    # Numa segunda aba, para esperar junto com o resto: sem a confirmação do canal, leva 20 s e não afirma o motivo
    outra = ctx.new_page()
    outra.on('pageerror', lambda e: erros.append(str(e)))
    abrir('SEMRESPOSTA', p=outra)
    chamar_pagina(outra, 'ldCanal', dict(video='SEMRESPOSTA', estado='ok', nome='Canal', detalhe=''))
    outra.wait_for_timeout(5000)
    expect(outra.locator('#carregando-titulo')).to_have_text('Carregando a legenda…')
    page.bring_to_front()

    # Vídeo novo, com a recusa confirmada pelo canal: o motivo em poucos segundos
    abrir('RECUSADO001')
    canal('RECUSADO001', 'erro', SORRY)
    expect(titulo).to_have_text('O YouTube recusou a sua internet', timeout=7000)
    expect(corpo).to_contain_text('troque o Wi-Fi pelos dados móveis')
    expect(page.locator('#carregando-roda')).to_be_hidden()
    expect(page.locator('#carregando-sem')).to_be_hidden()
    expect(page.locator('#carregando-diag')).to_be_visible()
    assert 'Recusa do YouTube: sim' in diag(), diag()
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(CAPTURAS, 'p52-recusa-360.png'))
    n = len(pedidos('canal'))
    page.wait_for_timeout(4000)  # a repetição automática do canal sairia em 3 s
    assert len(pedidos('canal')) == n, 'repetiu o pedido recusado'
    # Tentar de novo, ainda recusado: abre o vídeo outra vez, e o aviso volta
    page.click('#carregando-tentar')
    expect(titulo).to_have_text('Carregando a legenda…')
    esperar(lambda: len(pedidos('canal')) == n + 1, msg='pediu o canal de novo')
    canal('RECUSADO001', 'erro', SORRY)
    expect(titulo).to_have_text('O YouTube recusou a sua internet', timeout=7000)
    # Liberou: segue para a escolha do idioma
    page.evaluate("history.replaceState(null, '', location.href.replace('&mockRecusa=1', ''))")
    page.click('#carregando-tentar')
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=6000)
    expect(janela).to_be_hidden()

    # Vídeo salvo: o mesmo aviso, sem cutucar nem recarregar o player
    abrir(ID)
    canal(ID, 'erro', SORRY)
    expect(titulo).to_have_text('O YouTube recusou a sua internet', timeout=7000)
    expect(page.locator('#aviso-rede')).to_be_hidden()
    page.wait_for_timeout(1500)
    assert 'pedindo o trecho de novo' not in diag(), diag()
    # Os comentários dizem o mesmo motivo
    page.evaluate("document.querySelector('#btn-comentarios').click()")
    chamar_pagina(page, 'ldComentarios', dict(id=ID, pagina='', estado='erro', total=-1, proxima='', comentarios=[]))
    expect(page.locator('#comentarios-aviso')).to_contain_text('O YouTube está recusando a sua internet')
    page.evaluate('window.ldVoltar()')
    # A internet caiu e voltou (trocou para os dados móveis): tenta sozinho uma vez
    page.evaluate("history.replaceState(null, '', location.href.replace('&mockRecusa=1', ''))")
    page.evaluate("window.ldRede('0')")
    page.evaluate("window.ldRede('1')")
    esperar(lambda: estado(page) == 1, msg='tocou depois de trocar de internet')
    expect(janela).to_be_hidden()

    # Vídeo que carrega, com o canal recusado: nada de aviso
    abrir(ID, recusa=False)
    canal(ID, 'erro', SORRY)
    esperar(lambda: estado(page) == 1, msg='tocando')
    page.wait_for_timeout(4000)
    expect(janela).to_be_hidden()
    outra.bring_to_front()
    expect(outra.locator('#carregando-titulo')).to_have_text('O YouTube não entregou o vídeo', timeout=20000)
    expect(outra.locator('#carregando-texto')).to_contain_text('Pode ser uma recusa')
    outra.screenshot(path=os.path.join(CAPTURAS, 'p52-sem-resposta-360.png'))
    outra.click('#carregando-voltar')
    expect(outra.locator('#tela-assistir')).to_be_hidden()
    assert not erros, erros
    ctx.close()



def main():
    srv, porta = subir_servidor()
    base = f'http://localhost:{porta}/'
    url = base + '?mock=1'
    pasta = tempfile.mkdtemp(prefix='ld-e2e-')
    en, pt = criar_legendas(pasta)
    erros = []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915}, accept_downloads=True)
        page = ctx.new_page()
        page.on('pageerror', lambda e: erros.append(str(e)))
        page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
        t_abrir(page, url, en, pt)
        t_tocar(page)
        t_arrastar(page)
        t_toque(page)
        t_teclas(page)
        t_folga(page)
        t_extras(page)
        t_repeticao(page)
        t_lista(page)
        t_ab_invalido(page)
        t_recarregar(page, url)
        t_backup(page, url, pasta)
        t_compartilhar(page, base)
        t_link_automatico(page, base, en, pt)
        t_traducao_auto(page, base, en)
        t_dupla(page, base, pasta)
        t_prototipo(page, base)
        ctx.close()
        t_capturas(browser, url, en, pt)
        t_android(browser, base)
        t_app_novo(browser, base)
        t_so_automatica(browser, base)
        t_velocidade_fina(browser, base)
        t_dublado(browser, base)
        t_pontuacao_modelo(browser, base)
        t_pontuacao_nativa(browser, base)
        t_interface_idioma(browser, base)
        t_ao_vivo_shorts(browser, base)
        t_gancho(browser, base)
        t_youtube_shorts(browser, base)
        t_busca(browser, base)
        t_ajustes_22_11(browser, base, en, pt)
        t_permissao_erros(browser, base)
        t_ajustes_22_11_3(browser, base, en, pt)
        t_ajustes_22_11_4(browser, base)
        t_voz(browser, base, en, pt)
        t_p10_janela_audio(browser, base)
        t_midia(browser, base, en, pt)
        t_canal(browser, base, en, pt)
        t_toque_dos_lados(browser, base, en, pt)
        t_curtir_video(browser, base, en, pt)
        t_tela_cheia(browser, base, en, pt)
        t_carregando_comentarios(browser, base, en, pt)
        t_comentarios_do_short(browser, base, en, pt)
        t_qualidade(browser, base, en, pt)
        t_leitura_completa(browser, base, en, pt)
        t_resultados_durante_a_leitura(browser, base, en, pt)
        t_ia_por_onde_interessa(browser, base, en, pt)
        t_leitura_guardada(browser, base, en, pt)
        t_chave_youtube(browser, base, en, pt)
        t_leitura_pela_chave(browser, base, en, pt)
        t_palavra_inteira(browser, base, en, pt)
        t_recusa_do_youtube(browser, base, en, pt)
        browser.close()
    srv.shutdown()
    shutil.rmtree(pasta, ignore_errors=True)
    erros = [e for e in erros if 'i.ytimg.com' not in e and 'Failed to load resource' not in e]
    if erros:
        print('Erros no console da página:')
        for e in erros:
            print('  ', e)
        sys.exit(1)
    print(f'\n{len(resultados)} casos passaram. Capturas em tests/capturas/')


def t_p10_janela_audio(browser, base):
    """P10: nota do áudio e caixa "Aprimorar o áudio" na janela de idiomas (app 27+)."""
    ID = 'P10AUDIO000'
    ctx = browser.new_context(locale='pt-BR', viewport={'width': 412, 'height': 915})
    ctx.add_init_script("window.__msgs = []; window.LDNativo = { postMessage: (m) => window.__msgs.push(JSON.parse(m)) };")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    msgs = lambda acao: [m for m in page.evaluate('window.__msgs') if m.get('acao') == acao]

    def estado_app(**kw):
        page.evaluate('(e) => window.ldVozEstado(JSON.stringify(e))', {
            'modelo': kw.get('modelo', {'estado': 'ausente'}), 'videos': kw.get('videos', {}), 'fila': [],
            'usado': 0, 'livre': 5_000_000_000, 'segPorSeg': 0,
            'analises': kw.get('analises', {}), 'analisando': kw.get('analisando', '')})

    # Site (fora do app): o cartão não aparece
    page.goto(base + '?mock=1&app=android&apk=26')
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=8000)
    expect(page.locator('#cartao-audio')).to_be_hidden()
    page.click('#idioma-cancelar')

    # App 27: modelo ausente, analisando
    page.goto(base + '?mock=1&app=android&apk=27')
    esperar(lambda: msgs('vozEstado'), msg='pediu o estado da voz')
    estado_app()
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID}')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=8000)
    cartao = page.locator('#cartao-audio')
    expect(cartao).to_be_visible()
    esperar(lambda: msgs('vozAnalisar'), msg='pediu a nota')
    expect(cartao.locator('.audio-nota-texto')).to_have_text('Qualidade do áudio: analisando…')
    expect(cartao.locator('.audio-nota-roda')).to_be_visible()
    expect(cartao.locator('.audio-nota-valor')).to_be_hidden()
    expect(cartao.locator('.audio-itens')).to_be_hidden()
    # P15: enquanto analisa, o tratamento não é oferecido
    expect(cartao.locator('.audio-aprimorar-linha')).to_be_hidden()
    expect(cartao.locator('.audio-baixar')).to_be_hidden()
    expect(cartao.locator('.pm-texto')).to_contain_text('5 ou menos')
    # Nota baixa com modelo ausente: caixa desabilitada e desmarcada
    estado_app(analises={ID: {'nota': 3, 'fundo': 2, 'eco': 1, 'ruido': 1, 'versao': 4}})
    # P16: nota geral grande à direita e um item por linha com a nota alinhada
    expect(cartao.locator('.audio-nota-texto')).to_have_text('Qualidade do áudio')
    expect(cartao.locator('.audio-nota-valor')).to_have_text('3/10')
    expect(cartao.locator('.audio-nota-rotulo')).to_have_text('ruim')
    expect(cartao.locator('.audio-item')).to_have_count(3)
    expect(cartao.locator('.audio-item-nota')).to_have_text(['2/10', '1/10', '1/10'])
    expect(cartao.locator('.audio-item-nome').first).to_contain_text('Fundo sob a voz')
    expect(page.locator('#audio-aprimorar')).to_be_disabled()
    expect(cartao.locator('.audio-baixar')).to_have_text('Baixar modelo (316 MB)')
    expect(cartao.locator('.audio-nota-roda')).to_be_hidden()
    expect(page.locator('#audio-aprimorar')).not_to_be_checked()
    cartao.locator('.audio-baixar').click()
    esperar(lambda: msgs('vozBaixarModelo'), msg='pediu o download do modelo')
    estado_app(modelo={'estado': 'baixando', 'feitos': 100_000_000, 'total': 316_446_953},
               analises={ID: {'nota': 3, 'fundo': 2, 'eco': 1, 'ruido': 1, 'versao': 4}})
    expect(cartao.locator('.pm-barra')).to_be_visible()
    expect(cartao.locator('.audio-cancelar')).to_be_visible()
    expect(page.locator('#audio-aprimorar')).to_be_disabled()
    page.locator('#tela-idioma .caixa-idioma').screenshot(path=os.path.join(CAPTURAS, 'p10-baixando.png'))
    # Download terminou: a caixa habilita e vem marcada (nota ≤ 5)
    estado_app(modelo={'estado': 'pronto'}, analises={ID: {'nota': 3, 'fundo': 2, 'eco': 1, 'ruido': 1, 'versao': 4}})
    expect(page.locator('#audio-aprimorar')).to_be_enabled()
    expect(page.locator('#audio-aprimorar')).to_be_checked()
    page.locator('#tela-idioma .caixa-idioma').screenshot(path=os.path.join(CAPTURAS, 'p10-nota-baixa.png'))
    page.click('#idioma-ok')
    esperar(lambda: msgs('vozTratar'), msg='Começar com a caixa marcada trata o áudio')
    assert msgs('vozTratar')[-1]['id'] == ID
    assert page.evaluate('window.__ld.S.ajustes.vozAuto') is False

    # Nota alta (P15): a caixa nem aparece; Começar não trata
    ID2 = 'P10AUDIO001'
    page.goto(base + '?mock=1&app=android&apk=27')
    esperar(lambda: msgs('vozEstado'), msg='pediu o estado da voz')
    estado_app(modelo={'estado': 'pronto'}, analises={ID2: {'nota': 8, 'fundo': 0, 'eco': 0, 'ruido': 0, 'versao': 4}})
    page.evaluate(f"window.ldAbrirDoYoutube('https://m.youtube.com/watch?v={ID2}')")
    expect(page.locator('#tela-idioma')).to_be_visible(timeout=8000)
    expect(page.locator('#cartao-audio .audio-nota-texto')).to_have_text('Qualidade do áudio')
    expect(page.locator('#cartao-audio .audio-nota-valor')).to_have_text('8/10')
    expect(page.locator('#cartao-audio .audio-nota-rotulo')).to_have_text('boa')
    expect(page.locator('#cartao-audio .audio-item-nota')).to_have_text(['0/10', '0/10', '0/10'])
    # P16: nada cortado em 360 px (largura do conteúdo = largura da caixa)
    page.set_viewport_size({'width': 360, 'height': 740})
    assert page.evaluate("[...document.querySelectorAll('#cartao-audio .audio-item, #cartao-audio .audio-nota')].every(e => e.scrollWidth <= e.clientWidth + 1)")
    expect(page.locator('#cartao-audio .audio-aprimorar-linha')).to_be_hidden()
    expect(page.locator('#cartao-audio .pm-texto')).to_contain_text('já está bom')
    page.locator('#tela-idioma .caixa-idioma').screenshot(path=os.path.join(CAPTURAS, 'p15-nota-alta.png'))
    assert not msgs('vozAnalisar'), 'já tinha nota: não pede de novo'
    page.click('#idioma-ok')
    time.sleep(0.5)
    assert not msgs('vozTratar')
    ctx.close()
    assert not erros, erros
    print('ok  P10: nota do áudio e "Aprimorar o áudio" na janela de idiomas')


if __name__ == '__main__':
    main()
