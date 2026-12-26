"""P51: troca de versão do site e partida do app, com um servidor que entrega arquivos de versões misturadas.

Uso (na raiz do projeto): python tests/atualizacao_test.py          roda os casos ao mesmo tempo, um processo para cada
                          python tests/atualizacao_test.py mistura  roda só um
"""
import functools
import http.server
import io
import os
import shutil
import socketserver
import subprocess
import sys
import tarfile
import tempfile
import threading
import time

from playwright.sync_api import expect, sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAPTURAS = os.path.join(RAIZ, 'tests', 'capturas')
ANTES_DO_P51 = '670fae9'  # P50: sw.js que buscava cada arquivo na rede
APP = '?mock=1&app=android&apk=49'


def acrescentar(caminho, texto):
    with open(caminho, 'a', encoding='utf-8', newline='') as f:
        f.write(texto)


def criar_versoes(pasta):
    """v1 = o site de agora; v2 = com um nome novo que um arquivo importa do outro (o caso real do P50)."""
    v1, v2 = os.path.join(pasta, 'v1'), os.path.join(pasta, 'v2')
    os.makedirs(v1)
    for n in ('index.html', 'manifest.webmanifest', 'sw.js'):
        shutil.copy(os.path.join(RAIZ, n), v1)
    for n in ('css', 'js', 'icons'):
        shutil.copytree(os.path.join(RAIZ, n), os.path.join(v1, n))
    os.makedirs(os.path.join(v1, 'vendor', 'ort'))
    shutil.copy(os.path.join(RAIZ, 'vendor', 'ort', 'ort.wasm.bundle.min.mjs'), os.path.join(v1, 'vendor', 'ort'))
    acrescentar(os.path.join(v1, 'js', 'app.js'), '\nwindow.__versao = 1;\n')
    gerar = lambda v: subprocess.run(['node', os.path.join(RAIZ, 'notas-dev', 'versao.mjs'), v], check=True, stdout=subprocess.DEVNULL)
    gerar(v1)
    shutil.copytree(v1, v2)
    acrescentar(os.path.join(v2, 'js', 'app.js'), 'window.__versao = 2;\n')
    acrescentar(os.path.join(v2, 'js', 'comentarios.js'), '\nexport const NOVIDADE = 1;\n')
    acrescentar(os.path.join(v2, 'js', 'traducao.js'), "\nimport { NOVIDADE } from './comentarios.js';\nwindow.__novidade = NOVIDADE;\n")
    gerar(v2)
    return v1, v2


class Servidor(http.server.SimpleHTTPRequestHandler):
    """pasta = versão no ar; presos = {caminho: pasta} dos arquivos que um servidor do GitHub ainda entrega de outra."""
    estado = None

    def log_message(self, *a):
        pass

    def handle(self):
        try:
            super().handle()
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            pass  # a página recarregou no meio do arquivo

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def translate_path(self, path):
        limpo = path.split('?')[0].split('#')[0]
        self.directory = self.estado['presos'].get(limpo, self.estado['pasta'])
        return super().translate_path(path)


class Cena:
    def __init__(self, p, pasta_inicial, presos=None):
        self.estado = {'pasta': pasta_inicial, 'presos': presos or {}}
        socketserver.TCPServer.request_queue_size = 128
        handler = type('H', (Servidor,), {'estado': self.estado})
        self.srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
        self.srv.daemon_threads = True
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f'http://localhost:{self.srv.server_address[1]}/'
        self.navegador = p.chromium.launch()
        self.ctx = self.navegador.new_context(locale='pt-BR', viewport={'width': 360, 'height': 640}, device_scale_factor=2)
        # Vigia, desde o primeiro instante, se a tela antiga apareceu dentro do app; e conta as recargas.
        self.ctx.add_init_script("""window.LDNativo = { postMessage() {} };
          sessionStorage.setItem('t.cargas', Number(sessionStorage.getItem('t.cargas') || 0) + 1);
          setInterval(() => { const a = document.querySelector('#area-novo'); if (!a || !/app=android/.test(location.search)) return;
            const r = a.getBoundingClientRect(); if (!r.width) return;
            const e = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + 40, innerHeight - 1));
            if (e && a.contains(e)) sessionStorage.setItem('t.antiga', '1'); }, 15);""")
        self.page = self.ctx.new_page()

    def no_ar(self, pasta, presos=None):
        self.estado.update(pasta=pasta, presos=presos or {})

    versao = lambda self: self.js('window.__versao')
    cargas = lambda self: int(self.js("sessionStorage.getItem('t.cargas')"))
    caches = lambda self: self.js("caches.keys().then((k) => k.filter((n) => n.startsWith('ld-')).sort())")

    def js(self, codigo):
        for _ in range(20):  # a página pode estar recarregando
            try:
                return self.page.evaluate(codigo)
            except Exception as e:  # noqa: BLE001
                if 'context was destroyed' not in str(e) and 'navigation' not in str(e):
                    raise
                self.page.wait_for_timeout(100)
        raise AssertionError('a página não parou de recarregar')

    def ate(self, cond, limite=10, msg=''):
        fim = time.time() + limite
        while time.time() < fim:
            if cond():
                return
            self.page.wait_for_timeout(50)
        raise AssertionError(f'tempo esgotado: {msg}')

    def pronta(self, versao):
        """A versão está ligada e guardada, e a página é atendida por ela."""
        self.ate(lambda: self.versao() == versao and self.js("document.documentElement.classList.contains('ligou')"), msg=f'versão {versao} ligada')
        self.ate(lambda: len(self.caches()) == 1 and self.js('!!navigator.serviceWorker.controller'), msg='versão guardada')

    def sem_tela_antiga(self):
        assert self.js("sessionStorage.getItem('t.antiga')") is None, 'a tela antiga apareceu'

    def fechar(self):
        self.navegador.close()
        self.srv.shutdown()


def mistura(p, v1, v2):
    """Sem nada guardado, com arquivos de duas versões: recupera sozinho, com aviso, e abre o vídeo tocado antes."""
    c = Cena(p, v2, {'/js/comentarios.js': v1})
    c.page.goto(c.base + APP)
    c.js("localStorage.setItem('t.guardado', 'sim')")
    expect(c.page.locator('#partida-titulo')).to_have_text('Atualizando o app', timeout=30000)
    expect(c.page.locator('#partida-detalhe')).to_contain_text('NOVIDADE')
    assert c.cargas() == 4, c.cargas()  # a abertura e três tentativas
    c.page.wait_for_timeout(200)
    c.page.screenshot(path=os.path.join(CAPTURAS, 'p51-atualizando-360.png'))
    c.sem_tela_antiga()
    c.js("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=PENDENTE001')")
    c.page.click('#partida-tentar')  # ainda misturado: volta ao aviso, sem mostrar a tela antiga
    c.page.wait_for_timeout(1500)
    c.no_ar(v2)
    c.ate(lambda: c.versao() == 2, limite=20, msg='recuperou')
    expect(c.page.locator('#tela-assistir')).to_be_visible()
    assert c.js("window.__ld.S.registro.id") == 'PENDENTE001'
    assert c.js("localStorage.getItem('t.guardado')") == 'sim'
    expect(c.page.locator('#partida')).to_be_hidden()
    c.sem_tela_antiga()
    c.fechar()


def troca(p, v1, v2):
    """Versão nova chegando aos pedaços: fica a antiga, inteira; chegou toda: troca sozinha, uma vez."""
    c = Cena(p, v1)
    c.page.goto(c.base + APP)
    c.pronta(1)
    antes = c.caches()
    c.no_ar(v2, {'/js/comentarios.js': v1})
    c.page.goto(c.base + APP)
    c.page.wait_for_timeout(2500)
    assert c.versao() == 1 and c.caches() == antes, (c.versao(), c.caches())
    expect(c.page.locator('#btn-ir-youtube')).to_be_visible()
    c.no_ar(v2)
    n = c.cargas()
    c.page.goto(c.base + APP)
    c.ate(lambda: c.versao() == 2, limite=15, msg='trocou')
    c.pronta(2)
    assert c.caches() != antes, c.caches()
    c.page.wait_for_timeout(1500)
    assert c.cargas() == n + 2, (n, c.cargas())  # a abertura e a troca
    c.sem_tela_antiga()
    c.fechar()


def com_video(p, v1, v2):
    """Vídeo aberto não é interrompido: a troca espera ele fechar."""
    c = Cena(p, v1)
    c.page.goto(c.base + APP)
    c.pronta(1)
    c.js("window.ldAbrirDoYoutube('https://m.youtube.com/watch?v=ABERTO00001')")
    expect(c.page.locator('#tela-assistir')).to_be_visible()
    n = c.cargas()
    c.no_ar(v2)
    c.js('navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => 1)')
    c.ate(lambda: c.js('navigator.serviceWorker.getRegistration().then((r) => !!r.waiting)'), msg='versão nova esperando')
    c.page.wait_for_timeout(6500)
    assert c.versao() == 1 and c.cargas() == n, 'trocou com o vídeo aberto'
    c.js('window.ldVoltar()')
    if c.page.locator('#tela-assistir').is_visible():
        c.js('window.ldVoltar()')
    c.ate(lambda: c.versao() == 2, limite=15, msg='trocou depois de fechar')
    c.pronta(2)
    c.sem_tela_antiga()
    c.fechar()


def sem_internet(p, v1, v2):
    """Sem internet: abre pela versão guardada."""
    c = Cena(p, v1)
    c.page.goto(c.base + APP)
    c.pronta(1)
    c.ctx.set_offline(True)
    c.srv.shutdown()
    c.srv.server_close()
    c.page.goto(c.base + APP)
    c.ate(lambda: c.versao() == 1 and c.js("document.documentElement.classList.contains('ligou')"), msg='abriu sem internet')
    expect(c.page.locator('#btn-ir-youtube')).to_be_visible()
    c.sem_tela_antiga()
    c.navegador.close()


def da_versao_antiga(p, v1, v2):
    """Do sw.js de antes do P51 (o que está no celular do Heric) para o novo, sem perder o que está guardado."""
    velho = tempfile.mkdtemp(prefix='ld-velho-')
    dados = subprocess.run(['git', 'archive', ANTES_DO_P51, 'index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons', 'vendor/ort/ort.wasm.bundle.min.mjs'],
                           cwd=RAIZ, check=True, stdout=subprocess.PIPE).stdout
    with tarfile.open(fileobj=io.BytesIO(dados)) as t:
        t.extractall(velho, filter='data')
    c = Cena(p, velho)
    c.page.goto(c.base + APP)
    c.ate(lambda: c.caches() == ['ld-v87'] and c.js('!!navigator.serviceWorker.controller'), msg='versão antiga guardada')
    c.js("localStorage.setItem('ld.chaveYoutube', '{\"chave\":\"K\",\"ok\":true}')")
    c.js("caches.open('modelos-pontuacao-v1').then((x) => x.put('./m', new Response('m'))).then(() => 1)")
    c.no_ar(v1)
    c.page.goto(c.base + APP)
    c.ate(lambda: c.caches() and 'ld-v87' not in c.caches(), limite=20, msg='saiu da versão antiga')
    c.pronta(1)
    assert '"K"' in c.js("localStorage.getItem('ld.chaveYoutube')")
    assert c.js("caches.has('modelos-pontuacao-v1')") is True
    c.page.wait_for_timeout(1000)
    n = c.cargas()
    c.page.wait_for_timeout(1500)
    assert c.cargas() == n, 'ficou recarregando'
    c.fechar()
    shutil.rmtree(velho, ignore_errors=True)


CASOS = {f.__name__: f for f in (mistura, troca, com_video, sem_internet, da_versao_antiga)}


def rodar(nome):
    os.makedirs(CAPTURAS, exist_ok=True)
    pasta = tempfile.mkdtemp(prefix='ld-versoes-')
    t0 = time.time()
    try:
        v1, v2 = criar_versoes(pasta)
        with sync_playwright() as p:
            CASOS[nome](p, v1, v2)
        print(f'ok - {nome}: {CASOS[nome].__doc__} ({time.time() - t0:.0f} s)', flush=True)
    finally:
        shutil.rmtree(pasta, ignore_errors=True)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        rodar(sys.argv[1])
    else:
        ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), n]) for n in CASOS]
        sys.exit(1 if any([q.wait() for q in ps]) else 0)
