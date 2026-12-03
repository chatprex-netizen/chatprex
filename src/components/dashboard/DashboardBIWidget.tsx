import React, { useEffect, useState } from 'react';
import { Briefcase, Trophy, TrendingUp, AlertTriangle, Users } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { apiClient } from '../../lib/api-client';

interface BIData {
  portfolioByLine: Array<{
    portfolioType: string;
    totalUnits: number;
    availableUnits: number;
    reservedUnits: number;
    soldUnits: number;
    availableValue: number;
    soldValue: number;
  }>;
  agentLeaderboard: Array<{
    id: string;
    name: string;
    role: string;
    totalDeals: number;
    wonDeals: number;
    wonVolume: number;
  }>;
  cashflowProjection: Array<{
    month: string;
    expectedAmount: number;
    installmentsCount: number;
  }>;
  overdue: {
    overdueCount: number;
    overdueAmount: number;
  };
  totalClients: number;
}

const PORTFOLIO_LABELS: Record<string, string> = {
  propio: 'Propio',
  corretaje: 'Corretaje (3%-5%)',
  desarrollador: 'Desarrolladores',
};

export const DashboardBIWidget: React.FC = () => {
  const [data, setData] = useState<BIData | null>(null);

  useEffect(() => {
    apiClient
      .get<BIData>('/analytics/bi')
      .then((res) => {
        if (res && Array.isArray(res.portfolioByLine)) {
          setData(res);
        }
      })
      .catch(() => {});
  }, []);

  if (!data) return null;

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#004aad]" />
          <span>Analítica Gerencial (BI Inmobiliario)</span>
        </h3>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#004aad] dark:text-[#38BDF8] font-semibold">
            <Users className="w-3.5 h-3.5" /> {data.totalClients} clientes titulares
          </span>
          {Number(data.overdue?.overdueAmount || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              Mora: {Number(data.overdue.overdueAmount).toLocaleString('en-US')} ({data.overdue.overdueCount})
            </span>
          )}
        </div>
      </div>

      {/* 1. Cartera por Línea de Negocio */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.portfolioByLine.map((line) => (
          <div
            key={line.portfolioType}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-card space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-white">
                {PORTFOLIO_LABELS[line.portfolioType] || line.portfolioType}
              </span>
              <span className="text-[10.5px] font-semibold text-slate-500">
                {line.totalUnits} unidades
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10.5px] font-semibold">
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                {line.availableUnits} disp.
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                {line.reservedUnits} sep.
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {line.soldUnits} vend.
              </span>
            </div>
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Stock disponible:</span>
              <strong className="text-[#004aad] dark:text-[#38BDF8] tabular-nums">
                {Number(line.availableValue || 0).toLocaleString('en-US')}
              </strong>
            </div>
          </div>
        ))}
      </div>

      {/* 2. Flujo de Caja Proyectado + Ranking de Asesores */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Flujo de Caja Proyectado */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Flujo de Caja Proyectado (Cuotas por Cobrar)</span>
            </h4>
          </div>
          {data.cashflowProjection.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              Genera cronogramas de pagos en Finanzas para ver la proyección mensual.
            </div>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.cashflowProjection.map((c) => ({ ...c, expectedAmount: Number(c.expectedAmount) || 0 }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(val: any) => Number(val).toLocaleString('en-US')} />
                  <Bar dataKey="expectedAmount" name="Por cobrar" fill="#004aad" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Ranking de Asesores */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-card space-y-3">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>Ranking Comercial de Asesores</span>
          </h4>
          {data.agentLeaderboard.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              Sin actividad comercial registrada aún.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.agentLeaderboard.slice(0, 6).map((ag, idx) => (
                <div key={ag.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-white truncate">{ag.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {ag.totalDeals} oportunidades · {ag.wonDeals} ganadas
                      </div>
                    </div>
                  </div>
                  <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {Number(ag.wonVolume || 0).toLocaleString('en-US')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
