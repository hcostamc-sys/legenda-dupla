"""DNSMOS P.835 (Microsoft): nota de 1 a 5 da voz (SIG), do fundo (BAK) e geral (OVRL), sem referência.

    python3 -I dnsmos.py sig_bak_ovr.onnx SAIDA.csv ARQ.wav...

Mesma conta do dnsmos_local.py oficial (github.com/microsoft/DNS-Challenge, DNSMOS/, código MIT, modelo CC BY 4.0):
áudio mono a 16 kHz, janelas de 9,01 s andando de 1 em 1 s (áudio curto é repetido até 9,01 s), polinômio da
versão não personalizada, média das janelas. Só o modelo sig_bak_ovr.onnx (o P.808 não entra).
"""
import csv
import os
import sys

import numpy as np
import onnxruntime as ort
import soundfile as sf
from scipy.signal import resample_poly

FS = 16000
JANELA = 9.01
P_OVR = np.poly1d([-0.06766283, 1.11546468, 0.04602535])
P_SIG = np.poly1d([-0.08397278, 1.22083953, 0.0052439])
P_BAK = np.poly1d([-0.13166888, 1.60915514, -0.39604546])


def ler16k(caminho):
    x, taxa = sf.read(caminho, always_2d=True, dtype='float64')
    x = x.mean(axis=1)
    if taxa != FS:
        from math import gcd
        g = gcd(taxa, FS)
        x = resample_poly(x, FS // g, taxa // g)
    return x


def notas(sessao, audio):
    n = int(JANELA * FS)
    while len(audio) < n:
        audio = np.append(audio, audio)
    passos = int(np.floor(len(audio) / FS) - JANELA) + 1
    s, b, o = [], [], []
    for i in range(passos):
        seg = audio[i * FS:i * FS + n]
        if len(seg) < n:
            continue
        r = sessao.run(None, {'input_1': seg.astype('float32')[np.newaxis, :]})[0][0]
        s.append(P_SIG(r[0]))
        b.append(P_BAK(r[1]))
        o.append(P_OVR(r[2]))
    return float(np.mean(s)), float(np.mean(b)), float(np.mean(o))


def main(modelo, saida, arquivos):
    op = ort.SessionOptions()
    op.intra_op_num_threads = 4
    sessao = ort.InferenceSession(modelo, op, providers=['CPUExecutionProvider'])
    with open(saida, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['arquivo', 'SIG', 'BAK', 'OVRL'])
        for arq in arquivos:
            sig, bak, ovr = notas(sessao, ler16k(arq))
            w.writerow([os.path.basename(arq), f'{sig:.3f}', f'{bak:.3f}', f'{ovr:.3f}'])
            print(f'{os.path.basename(arq):34s} SIG {sig:.2f}  BAK {bak:.2f}  OVRL {ovr:.2f}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
