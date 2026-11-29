import assert from 'node:assert/strict';
import test from 'node:test';
import { chaveDia, totaisPorPeriodo, formatarTempoAssistido } from '../js/armazenamento.js';

// Datas no fuso local (o mesmo que o app usa).
const dia = (a, m, d, h = 12) => new Date(a, m - 1, d, h);

test('chaveDia usa o dia local com zeros', () => {
  assert.equal(chaveDia(dia(2026, 3, 5)), '2026-03-05');
  assert.equal(chaveDia(dia(2026, 12, 31, 23)), '2026-12-31');
});

test('soma por período num dia comum', () => {
  // 29/11/2026 é domingo: a semana vai de segunda 23/11 a domingo 29/11.
  const dias = { '2026-11-29': 60, '2026-11-23': 120, '2026-11-22': 300, '2026-11-01': 7, '2026-01-01': 11, '2025-12-31': 1000 };
  assert.deepEqual(totaisPorPeriodo(dias, dia(2026, 11, 29)), {
    total: 1498, hoje: 60, semana: 180, mes: 487, ano: 498,
  });
});

test('segunda-feira começa semana nova', () => {
  const dias = { '2026-11-29': 60, '2026-11-30': 5 };
  const r = totaisPorPeriodo(dias, dia(2026, 11, 30, 0));
  assert.equal(r.hoje, 5);
  assert.equal(r.semana, 5);
  assert.equal(r.mes, 65); // 30/11 ainda é novembro
  assert.equal(r.ano, 65);
});

test('semana que cruza a virada do mês e do ano', () => {
  // 31/12/2026 é quinta; a semana vai de 28/12/2026 a 03/01/2027.
  const dias = { '2026-12-27': 1, '2026-12-28': 10, '2026-12-31': 20, '2027-01-01': 40, '2027-01-03': 80, '2027-01-04': 160 };
  const r1 = totaisPorPeriodo(dias, dia(2026, 12, 31));
  assert.deepEqual(r1, { total: 311, hoje: 20, semana: 150, mes: 31, ano: 31 });
  const r2 = totaisPorPeriodo(dias, dia(2027, 1, 2));
  assert.deepEqual(r2, { total: 311, hoje: 0, semana: 150, mes: 280, ano: 280 });
});

test('sem dados ou com lixo dá zero', () => {
  assert.deepEqual(totaisPorPeriodo({}, dia(2026, 5, 5)), { total: 0, hoje: 0, semana: 0, mes: 0, ano: 0 });
  assert.deepEqual(totaisPorPeriodo(null, dia(2026, 5, 5)), { total: 0, hoje: 0, semana: 0, mes: 0, ano: 0 });
  assert.equal(totaisPorPeriodo({ '2026-05-05': -3, '2026-05-04': NaN }, dia(2026, 5, 5)).total, 0);
});

test('formato do tempo', () => {
  assert.equal(formatarTempoAssistido(0), '0 min');
  assert.equal(formatarTempoAssistido(59), '0 min');
  assert.equal(formatarTempoAssistido(60), '1 min');
  assert.equal(formatarTempoAssistido(45 * 60 + 30), '45 min');
  assert.equal(formatarTempoAssistido(3600), '1 h');
  assert.equal(formatarTempoAssistido(2 * 3600 + 15 * 60 + 59), '2 h 15 min');
  assert.equal(formatarTempoAssistido(250 * 3600 + 60), '250 h 1 min');
  assert.equal(formatarTempoAssistido(undefined), '0 min');
});
