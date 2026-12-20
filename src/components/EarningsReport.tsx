import { useState } from 'react';
import { operationDay } from '../features/trips/lifecycle';
import { formatTripAmount, tripCurrency } from '../features/trips/money';
import { summarizeRecordedExpenses, summarizeReport } from '../features/profile/driver-report';
import { useDriverReport } from '../features/profile/useDriverReport';
import { RequestFeedback } from '../shared/ui/RequestFeedback';
import type { Expense, UserSettings } from '../types';

export default function EarningsReport({ expenses, settings }: { expenses: Expense[]; settings: UserSettings }) {
  const today = operationDay();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const { days, loading, error, valid, refresh } = useDriverReport(from, to);
  const { served, byCurrency } = summarizeReport(days);
  const { serviceValue, gross, refunded, net } = byCurrency[tripCurrency];
  const formatArs = (value: number) => formatTripAmount(value, tripCurrency);
  const recordedCosts = summarizeRecordedExpenses(expenses, from, to);
  const localNumber = (value: number) => value.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const indicators = [['Viajes finalizados', served], ['Tarifas de servicios prestados', formatArs(serviceValue)],
    ['Cobrado en línea (bruto)', formatArs(gross)], ['Devoluciones y contracargos', formatArs(refunded)],
    ['Cobrado en línea (neto de devoluciones)', formatArs(net)]];
  return <section className="space-y-4">
    <h2 className="ui-subtitle">Servicios y cobros</h2>
    <p className="text-sm">Las fechas corresponden al día en que terminó el servicio en Buenos Aires. La tarifa no demuestra cobro. No se incluyen pagos en efectivo no registrados, comisiones ni gastos en el neto en línea.</p>
    <div className="ui-toolbar flex flex-wrap items-end gap-2">
      <label className="grid min-w-0 flex-1 gap-1 text-sm [min-inline-size:min(100%,9.25rem)]">Desde <input className="ui-field w-full" type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label className="grid min-w-0 flex-1 gap-1 text-sm [min-inline-size:min(100%,9.25rem)]">Hasta <input className="ui-field w-full" type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
      <button type="button" className="ui-button" onClick={() => { setFrom(today); setTo(today); }}>Hoy</button>
      <button type="button" className="ui-button" onClick={() => { setFrom(`${today.slice(0, 7)}-01`); setTo(today); }}>Este mes</button>
      <button type="button" className="ui-button" onClick={refresh} disabled={!valid || loading}>Actualizar</button>
    </div>
    {!valid ? <p role="alert" className="ui-notice" data-tone="warning">Elegí un rango válido de hasta 371 días inclusive.</p> : error || loading
      ? <RequestFeedback loading={loading} error={error} onRetry={refresh} loadingText="Cargando reporte…" /> : <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {indicators.map(([label, value]) => <div key={label} className="ui-card p-3"><dt>{label}</dt><dd className="text-xl font-bold tabular-nums">{value}</dd></div>)}
          </dl>
          {!days.length ? <p className="ui-empty">No hay servicios registrados como finalizados en el período.</p> : <div className="ui-card overflow-auto" tabIndex={0} role="region" aria-label="Desglose diario de cobros">
            <table className="w-full text-left text-sm"><thead><tr>{['Día', 'Finalizados', 'Tarifas', 'Cobrado en línea', 'Devuelto'].map(label => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
              <tbody>{days.map(day => <tr key={day.day} className="border-t border-slate-500/30">
                <td className="p-2">{day.day}</td><td className="p-2">{day.served}</td><td className="p-2">{formatArs(Number(day.service_value))}</td>
                <td className="p-2">{formatArs(Number(day.online_gross))}</td><td className="p-2">{formatArs(Number(day.online_refunded))}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </>}
    {valid && <div className="ui-card space-y-1 p-3 text-sm">
      <h3 className="font-bold">Gastos y costos de referencia</h3>
      <p>Gastos registrados en el rango ({recordedCosts.count}): {localNumber(recordedCosts.amount)}</p>
      <p>Seguro y patente configurados por mes: {localNumber(settings.insuranceMonthly + settings.registrationMonthly)}</p>
      <p>No se restan del cobro en línea: los gastos y costos configurados no tienen moneda verificada.</p>
    </div>}
  </section>;
}
