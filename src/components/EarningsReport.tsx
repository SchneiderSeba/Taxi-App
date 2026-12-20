import { useEffect, useMemo, useState } from 'react';
import { clientSupaBase } from '../supabase/client';
import { formatArs, operationDay } from '../features/trips/lifecycle';
import type { Expense, UserSettings } from '../types';
import type { Database } from '../supabase/database.types';

type Day = Database['public']['Functions']['taxi_driver_daily_totals']['Returns'][number];

export default function EarningsReport({ expenses, settings }: { expenses: Expense[]; settings: UserSettings }) {
  const today = operationDay();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [days, setDays] = useState<Day[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refresh, setRefresh] = useState(0);
  const length = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  const valid = length >= 0 && length <= 370;
  useEffect(() => {
    if (!valid) return;
    let active = true;
    setState('loading');
    void clientSupaBase.rpc('taxi_driver_daily_totals', { p_from: from, p_to: to })
      .then(({ data, error }) => {
        if (!active) return;
        setState(error ? 'error' : 'ready');
        setDays(data ?? []);
      });
    return () => { active = false; };
  }, [from, to, valid, refresh]);
  const totals = useMemo(() => days.reduce((sum, day) => ({
    served: sum.served + day.served,
    value: sum.value + Number(day.service_value),
    gross: sum.gross + Number(day.online_gross),
    refunded: sum.refunded + Number(day.online_refunded),
  }), { served: 0, value: 0, gross: 0, refunded: 0 }), [days]);
  const expensesInRange = valid ? expenses.filter(expense => expense.date >= from && expense.date <= to) : [];
  const recordedCosts = expensesInRange.reduce((sum, expense) => sum + expense.amount, 0);
  const localNumber = (value: number) => value.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const indicators = [['Viajes finalizados', totals.served], ['Tarifas de servicios prestados', formatArs(totals.value)],
    ['Cobrado en línea (bruto)', formatArs(totals.gross)], ['Devoluciones y contracargos', formatArs(totals.refunded)],
    ['Cobrado en línea (neto de devoluciones)', formatArs(totals.gross - totals.refunded)]];
  return <section className="space-y-4 rounded-2xl bg-white/70 p-5 text-slate-950 dark:bg-slate-900/80 dark:text-white">
    <h2 className="text-xl font-bold">Servicios y cobros</h2>
    <p className="text-sm">Las fechas corresponden al día en que terminó el servicio en Buenos Aires. La tarifa no demuestra cobro. No se incluyen pagos en efectivo no registrados, comisiones ni gastos en el neto en línea.</p>
    <div className="flex flex-wrap gap-3">
      <label className="grid gap-1">Desde <input className="rounded border px-2 text-slate-950" type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label className="grid gap-1">Hasta <input className="rounded border px-2 text-slate-950" type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
      <button type="button" className="self-end rounded border px-3 py-1" onClick={() => { setFrom(today); setTo(today); }}>Hoy</button>
      <button type="button" className="self-end rounded border px-3 py-1" onClick={() => { setFrom(`${today.slice(0, 7)}-01`); setTo(today); }}>Este mes</button>
      <button type="button" className="self-end rounded border px-3 py-1" onClick={() => setRefresh(previous => previous + 1)}>Actualizar</button>
    </div>
    {!valid ? <p role="alert">Elegí un rango válido de hasta 371 días inclusive.</p> : state === 'error'
      ? <p role="alert">No se pudo cargar el reporte.</p> : state === 'loading'
        ? <p role="status">Cargando reporte…</p> : <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {indicators.map(([label, value]) => <div key={label} className="rounded-lg border border-emerald-500/30 p-3"><dt>{label}</dt><dd className="text-xl font-bold">{value}</dd></div>)}
          </dl>
          {!days.length ? <p>No hay servicios registrados como finalizados en el período.</p> : <div className="overflow-auto">
            <table className="w-full text-left text-sm"><thead><tr>{['Día', 'Finalizados', 'Tarifas', 'Cobrado en línea', 'Devuelto'].map(label => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
              <tbody>{days.map(day => <tr key={day.day} className="border-t border-slate-500/30">
                <td className="p-2">{day.day}</td><td className="p-2">{day.served}</td><td className="p-2">{formatArs(Number(day.service_value))}</td>
                <td className="p-2">{formatArs(Number(day.online_gross))}</td><td className="p-2">{formatArs(Number(day.online_refunded))}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </>}
    {valid && <div className="space-y-1 rounded-lg border border-slate-500/30 p-3 text-sm">
      <h3 className="font-bold">Gastos y costos de referencia</h3>
      <p>Gastos registrados en el rango ({expensesInRange.length}): {localNumber(recordedCosts)}</p>
      <p>Seguro y patente configurados por mes: {localNumber(settings.insuranceMonthly + settings.registrationMonthly)}</p>
      <p>No se restan del cobro en línea: los gastos y costos configurados no tienen moneda verificada.</p>
    </div>}
  </section>;
}
