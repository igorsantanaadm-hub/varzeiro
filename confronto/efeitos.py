#!/usr/bin/env python3
# 🔊 Som do estádio feito por conta (sem amostras de terceiros): torcida ao fundo, apito, chute e bipe.
# Uso: python3 efeitos.py pedido.json   ·   pedido = { "duracao": s, "destino": "x.wav", "eventos": [{ "t": s, "tipo": "chute" }] }
import json, sys
import numpy as np
import soundfile as sf

SR = 24000
rng = np.random.default_rng(7)


def faixa(n, lo, hi):   # ruído só entre duas frequências
    f = np.fft.rfft(rng.standard_normal(n)); h = np.fft.rfftfreq(n, 1 / SR)
    f *= np.exp(-((np.log(np.maximum(h, 1)) - np.log((lo * hi) ** .5)) / np.log((hi / lo) ** .5)) ** 2)
    x = np.fft.irfft(f, n); return x / np.max(np.abs(x))


def eixo(d): return np.arange(int(d * SR)) / SR


def som(tipo):
    if tipo == 'apito':
        t = eixo(.55); return .22 * np.sin(2 * np.pi * 2750 * t + 5 * np.sin(2 * np.pi * 32 * t)) * np.minimum(1, t * 60) * np.minimum(1, (.55 - t) * 25)
    if tipo == 'chute':
        t = eixo(.25); return .9 * np.sin(2 * np.pi * (60 * t + 7 * (1 - np.exp(-t * 30)))) * np.exp(-t * 18) + .25 * faixa(len(t), 900, 4000) * np.exp(-t * 60)
    t = eixo(.16); return .25 * np.sign(np.sin(2 * np.pi * np.where(t < .07, 660, 990) * t)) * np.exp(-t * 14)   # bipe de videogame


p = json.load(open(sys.argv[1], encoding='utf-8'))
n = int(p['duracao'] * SR); t = np.arange(n) / SR
mix = .10 * faixa(n, 250, 1100) * (1 + .35 * np.sin(t * .9) + .2 * np.sin(t * 2.3))
for e in p['eventos']:
    s = som(e['tipo']); i = int(e['t'] * SR); s = s[:max(0, n - i)]; mix[i:i + len(s)] += s
sf.write(p['destino'], np.tanh(mix), SR)
