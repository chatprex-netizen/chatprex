import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, MessageCircle, ShieldCheck, Sliders, Landmark } from 'lucide-react';

interface FinanceSimulatorProps {
  currency: 'S/' | 'USD';
  onSendSimulation: (message: string) => void;
}

type FinancingMode = 'directo' | 'bancario';

export const FinanceSimulator: React.FC<FinanceSimulatorProps> = ({
  currency: initialCurrency,
  onSendSimulation,
}) => {
  const [activeCurrency, setActiveCurrency] = useState<'S/' | 'USD'>(initialCurrency || 'S/');
  const [mode, setMode] = useState<FinancingMode>('directo');

  useEffect(() => {
    if (initialCurrency) {
      setActiveCurrency(initialCurrency);
    }
  }, [initialCurrency]);

  const isSoles = activeCurrency === 'S/';
  const minPrice = isSoles ? 10000 : 1000;
  const maxPrice = isSoles ? 1000000 : 300000;
  const stepPrice = isSoles ? 2500 : 500;

  const [propertyPrice, setPropertyPrice] = useState(isSoles ? 150000 : 40000);
  const [initialPct, setInitialPct] = useState(30);

  // Plazo para financiamiento directo (meses: 1 - 60)
  const [directMonths, setDirectMonths] = useState(36);
  const [isCustomDirectMonths, setIsCustomDirectMonths] = useState(false);

  // Parámetros dinámicos para financiamiento bancario (años: 1 - 20)
  const [bankYears, setBankYears] = useState(15);
  const [isCustomBankYears, setIsCustomBankYears] = useState(false);
  const [teaPct, setTeaPct] = useState(isSoles ? 9.5 : 8.2); // TEA anual (%)
  const [desgravamenPct, setDesgravamenPct] = useState(0.045); // % mensual sobre saldo
  const [riskInsurancePct, setRiskInsurancePct] = useState(0.025); // % mensual sobre valor del inmueble

  const handleCurrencyChange = (newCurr: 'S/' | 'USD') => {
    if (newCurr === activeCurrency) return;
    setActiveCurrency(newCurr);
    if (newCurr === 'USD') {
      const converted = Math.max(1000, Math.round(propertyPrice / 3.75 / 500) * 500);
      setPropertyPrice(Math.min(converted, 300000));
      setTeaPct(8.2);
    } else {
      const converted = Math.max(10000, Math.round((propertyPrice * 3.75) / 2500) * 2500);
      setPropertyPrice(Math.min(converted, 1000000));
      setTeaPct(9.5);
    }
  };

  const handleModeChange = (newMode: FinancingMode) => {
    setMode(newMode);
    if (newMode === 'bancario' && initialPct > 30) {
      setInitialPct(20);
    }
  };

  // Cálculos matemáticos
  const initialAmount = Math.round((propertyPrice * initialPct) / 100);
  const loanAmount = Math.max(0, propertyPrice - initialAmount);

  const calculation = useMemo(() => {
    if (mode === 'directo') {
      const months = Math.max(1, directMonths);
      const monthlyPayment = Math.round(loanAmount / months);
      return {
        months,
        monthlyTotal: monthlyPayment,
        baseInstallment: monthlyPayment,
        desgravamenMonthly: 0,
        riskMonthly: 0,
        temPct: 0,
        totalInterest: 0,
      };
    }

    // Crédito Hipotecario Bancario (Fórmula SBS: TEM = (1 + TEA)^(1/12) - 1)
    const months = Math.max(12, bankYears * 12);
    const tem = Math.pow(1 + teaPct / 100, 1 / 12) - 1;
    const desgRate = desgravamenPct / 100;
    const combinedRate = tem + desgRate;

    const pmt = (principal: number, rate: number, n: number) => {
      if (principal <= 0) return 0;
      if (rate <= 0) return principal / n;
      const factor = Math.pow(1 + rate, n);
      return (principal * rate * factor) / (factor - 1);
    };

    const baseInstallment = pmt(loanAmount, tem, months);
    const installmentWithDesg = pmt(loanAmount, combinedRate, months);
    const desgravamenMonthly = Math.max(0, installmentWithDesg - baseInstallment);
    const riskMonthly = propertyPrice * (riskInsurancePct / 100);
    const monthlyTotal = installmentWithDesg + riskMonthly;
    const totalInterest = Math.max(0, baseInstallment * months - loanAmount);

    return {
      months,
      monthlyTotal: Math.round(monthlyTotal),
      baseInstallment: Math.round(baseInstallment),
      desgravamenMonthly: Math.round(desgravamenMonthly),
      riskMonthly: Math.round(riskMonthly),
      temPct: tem * 100,
      totalInterest: Math.round(totalInterest),
    };
  }, [mode, loanAmount, propertyPrice, directMonths, bankYears, teaPct, desgravamenPct, riskInsurancePct]);

  const handleSendToWhatsApp = () => {
    const currSymbol = activeCurrency === 'S/' ? 'S/' : 'USD $';
    let msg = '';
    if (mode === 'directo') {
      msg =
        `¡Hola! Hice una simulación de Financiamiento Directo para un inmueble de ${currSymbol} ${propertyPrice.toLocaleString('en-US')}.\n` +
        `- Inicial (${initialPct}%): ${currSymbol} ${initialAmount.toLocaleString('en-US')}\n` +
        `- Saldo a financiar: ${currSymbol} ${loanAmount.toLocaleString('en-US')}\n` +
        `- Plazo: ${calculation.months} cuotas fijas de ${currSymbol} ${calculation.monthlyTotal.toLocaleString('en-US')}/mes.\n` +
        `¿Cómo podemos iniciar la evaluación y disponibilidad?`;
    } else {
      msg =
        `¡Hola! Hice una simulación de Financiamiento Bancario para un inmueble de ${currSymbol} ${propertyPrice.toLocaleString('en-US')}.\n` +
        `- Inicial (${initialPct}%): ${currSymbol} ${initialAmount.toLocaleString('en-US')}\n` +
        `- Monto a financiar: ${currSymbol} ${loanAmount.toLocaleString('en-US')}\n` +
        `- Plazo: ${bankYears} años (${calculation.months} cuotas)\n` +
        `- TEA: ${teaPct.toFixed(1)}% | Desgravamen: ${desgravamenPct.toFixed(3)}% | Todo Riesgo: ${riskInsurancePct.toFixed(3)}%\n` +
        `- Cuota mensual estimada: ${currSymbol} ${calculation.monthlyTotal.toLocaleString('en-US')}/mes.\n` +
        `¿Me pueden asesorar con la evaluación bancaria?`;
    }
    onSendSimulation(msg);
  };

  return (
    <section id="financiamiento" className="scroll-mt-20 w-full max-w-5xl mx-auto px-3 sm:px-4 py-10 sm:py-14 font-sans">
      <div className="rounded-3xl bg-white dark:bg-[#12151E] border border-[#E5E7EB] dark:border-white/[0.08] p-5 sm:p-8 text-[#202020] dark:text-white transition-colors shadow-sm">
        {/* Header del Simulador con Selector de Modalidad y Moneda */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-5 border-b border-[#F1F3F5] dark:border-white/[0.08]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#F7F8FA] dark:bg-[#181C27] text-[#1154FF] dark:text-[#38BDF8] border border-[#E5E7EB] dark:border-white/[0.08]">
              <Calculator className="w-3.5 h-3.5" />
              <span>Simulador de Financiamiento</span>
            </div>
            <h2 className="font-manrope font-bold text-xl sm:text-2xl tracking-tight text-[#202020] dark:text-white">
              {mode === 'directo'
                ? 'Calcula tu Cuota Mensual Sin Intereses'
                : 'Simula tu Crédito Hipotecario Bancario'}
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
              {mode === 'directo'
                ? 'Facilidades de pago directo con cuotas fijas a tu medida.'
                : 'Proyección dinámica hasta 20 años con TEA, seguro de desgravamen y seguro todo riesgo.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
            {/* Selector Directo vs Bancario */}
            <div className="flex items-center gap-1 bg-[#F1F3F5] dark:bg-[#181C27] p-1 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => handleModeChange('directo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'directo'
                    ? 'bg-white dark:bg-[#1154FF] text-[#1154FF] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#202020] dark:hover:text-white'
                }`}
              >
                Pago Directo
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('bancario')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  mode === 'bancario'
                    ? 'bg-white dark:bg-[#1154FF] text-[#1154FF] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#202020] dark:hover:text-white'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Bancario (20 años)</span>
              </button>
            </div>

            {/* Toggle de Moneda S/ vs USD */}
            <div className="flex items-center gap-1 bg-[#F1F3F5] dark:bg-[#181C27] p-1 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => handleCurrencyChange('S/')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeCurrency === 'S/'
                    ? 'bg-white dark:bg-[#1154FF] text-[#1154FF] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#202020] dark:hover:text-white'
                }`}
              >
                Soles (S/)
              </button>
              <button
                type="button"
                onClick={() => handleCurrencyChange('USD')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeCurrency === 'USD'
                    ? 'bg-white dark:bg-[#1154FF] text-[#1154FF] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#202020] dark:hover:text-white'
                }`}
              >
                Dólares (USD)
              </button>
            </div>
          </div>
        </div>

        {/* Grid de 2 Columnas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Controles (7 cols) */}
          <div className="lg:col-span-7 space-y-4 bg-[#F7F8FA] dark:bg-[#181C27] p-4 sm:p-5 rounded-2xl border border-[#E5E7EB] dark:border-white/[0.08]">
            {/* 1. Valor del Inmueble */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Valor del Inmueble</span>
                <span className="font-manrope font-bold text-[15px] sm:text-[17px] text-[#202020] dark:text-white tabular-nums">
                  {activeCurrency} {propertyPrice.toLocaleString('en-US')}
                </span>
              </div>
              <input
                type="range"
                min={minPrice}
                max={maxPrice}
                step={stepPrice}
                value={propertyPrice}
                onChange={(e) => setPropertyPrice(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium tabular-nums">
                <span>Mín: {activeCurrency} {minPrice.toLocaleString('en-US')}</span>
                <span>Máx: {activeCurrency} {maxPrice.toLocaleString('en-US')}</span>
              </div>
            </div>

            {/* 2. Porcentaje de Inicial */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Cuota Inicial ({initialPct}%)
                </span>
                <span className="font-manrope font-bold text-xs sm:text-sm text-[#1154FF] dark:text-[#38BDF8] tabular-nums">
                  {activeCurrency} {initialAmount.toLocaleString('en-US')}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[10, 20, 30, 50].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setInitialPct(pct)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      initialPct === pct
                        ? 'bg-[#1154FF] text-white shadow-sm'
                        : 'bg-white dark:bg-[#1E2333] text-[#202020] dark:text-slate-300 border border-[#E5E7EB] dark:border-white/[0.08] hover:bg-[#F1F3F5] dark:hover:bg-[#252B3E]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Plazo de Financiamiento */}
            {mode === 'directo' ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Plazo de Financiamiento</span>
                  <span className="font-manrope font-bold text-xs sm:text-sm text-[#202020] dark:text-white tabular-nums">
                    {directMonths} {directMonths === 1 ? 'Mes' : 'Meses'} ({Number((directMonths / 12).toFixed(1))} años)
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {[12, 24, 36].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setDirectMonths(m);
                        setIsCustomDirectMonths(false);
                      }}
                      className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        !isCustomDirectMonths && directMonths === m
                          ? 'bg-[#1154FF] text-white shadow-sm'
                          : 'bg-white dark:bg-[#1E2333] text-[#202020] dark:text-slate-300 border border-[#E5E7EB] dark:border-white/[0.08] hover:bg-[#F1F3F5] dark:hover:bg-[#252B3E]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setIsCustomDirectMonths(!isCustomDirectMonths)}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      isCustomDirectMonths
                        ? 'bg-[#1154FF] text-white shadow-sm'
                        : 'bg-white dark:bg-[#1E2333] text-[#202020] dark:text-slate-300 border border-[#E5E7EB] dark:border-white/[0.08] hover:bg-[#F1F3F5] dark:hover:bg-[#252B3E]'
                    }`}
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Ajustar</span>
                  </button>
                </div>

                {isCustomDirectMonths && (
                  <div className="pt-2 space-y-1">
                    <input
                      type="range"
                      min="1"
                      max="60"
                      step="1"
                      value={directMonths}
                      onChange={(e) => setDirectMonths(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                      <span>1 mes</span>
                      <span>60 meses (5 años)</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Plazo Bancario hasta 20 años */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Plazo Bancario</span>
                    <span className="font-manrope font-bold text-xs sm:text-sm text-[#202020] dark:text-white tabular-nums">
                      {bankYears} {bankYears === 1 ? 'Año' : 'Años'} ({bankYears * 12} cuotas)
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {[5, 10, 15, 20].map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          setBankYears(yr);
                          setIsCustomBankYears(false);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          !isCustomBankYears && bankYears === yr
                            ? 'bg-[#1154FF] text-white shadow-sm'
                            : 'bg-white dark:bg-[#1E2333] text-[#202020] dark:text-slate-300 border border-[#E5E7EB] dark:border-white/[0.08] hover:bg-[#F1F3F5] dark:hover:bg-[#252B3E]'
                        }`}
                      >
                        {yr}a
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsCustomBankYears(!isCustomBankYears)}
                      className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        isCustomBankYears
                          ? 'bg-[#1154FF] text-white shadow-sm'
                          : 'bg-white dark:bg-[#1E2333] text-[#202020] dark:text-slate-300 border border-[#E5E7EB] dark:border-white/[0.08] hover:bg-[#F1F3F5] dark:hover:bg-[#252B3E]'
                      }`}
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Ajustar</span>
                    </button>
                  </div>

                  {isCustomBankYears && (
                    <div className="pt-2 space-y-1">
                      <input
                        type="range"
                        min="1"
                        max="20"
                        step="1"
                        value={bankYears}
                        onChange={(e) => setBankYears(Number(e.target.value))}
                        className="w-full h-1.5 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
                      />
                      <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                        <span>1 año (12 cuotas)</span>
                        <span>20 años (240 cuotas)</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Parámetros Dinámicos Bancarios: TEA + Desgravamen + Todo Riesgo */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E7EB] dark:border-white/[0.08]">
                  {/* TEA Anual */}
                  <div className="bg-white dark:bg-[#1E2333] p-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">TEA Anual</span>
                      <span className="font-bold text-[#1154FF] dark:text-[#38BDF8] tabular-nums">
                        {teaPct.toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="18"
                      step="0.1"
                      value={teaPct}
                      onChange={(e) => setTeaPct(Number(e.target.value))}
                      className="w-full h-1 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
                    />
                    <div className="flex justify-between text-[9px] text-slate-400 tabular-nums">
                      <span>5%</span>
                      <span>TEM: {calculation.temPct.toFixed(2)}%</span>
                      <span>18%</span>
                    </div>
                  </div>

                  {/* Seguro de Desgravamen */}
                  <div className="bg-white dark:bg-[#1E2333] p-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Desgravamen</span>
                      <span className="font-bold text-[#202020] dark:text-white tabular-nums">
                        {desgravamenPct.toFixed(3)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="0.15"
                      step="0.005"
                      value={desgravamenPct}
                      onChange={(e) => setDesgravamenPct(Number(e.target.value))}
                      className="w-full h-1 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
                    />
                    <div className="flex justify-between text-[9px] text-slate-400 tabular-nums">
                      <span>0%</span>
                      <span>Mensual s/ saldo</span>
                      <span>0.15%</span>
                    </div>
                  </div>

                  {/* Seguro contra Todo Riesgo */}
                  <div className="bg-white dark:bg-[#1E2333] p-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Todo Riesgo</span>
                      <span className="font-bold text-[#202020] dark:text-white tabular-nums">
                        {riskInsurancePct.toFixed(3)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="0.1"
                      step="0.005"
                      value={riskInsurancePct}
                      onChange={(e) => setRiskInsurancePct(Number(e.target.value))}
                      className="w-full h-1 bg-slate-200 dark:bg-[#252B3E] rounded-lg appearance-none cursor-pointer accent-[#1154FF] dark:accent-[#38BDF8]"
                    />
                    <div className="flex justify-between text-[9px] text-slate-400 tabular-nums">
                      <span>0%</span>
                      <span>Mensual s/ inmueble</span>
                      <span>0.10%</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-[#E5E7EB] dark:border-white/[0.08]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1154FF] dark:text-[#38BDF8] shrink-0" />
              <span>
                {mode === 'directo'
                  ? `Financiamiento directo con cuotas fijas en ${isSoles ? 'Soles' : 'Dólares'}`
                  : `Cálculo referencial bajo sistema francés en ${isSoles ? 'Soles' : 'Dólares'} sujeto a evaluación bancaria`}
              </span>
            </div>
          </div>

          {/* Tarjeta de Resumen (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between p-5 sm:p-6 rounded-2xl bg-[#F7F8FA] dark:bg-[#181C27] border border-[#E5E7EB] dark:border-white/[0.08] shadow-sm space-y-5">
            <div>
              <span className="text-[11px] text-slate-400 block font-medium uppercase tracking-wider">
                {mode === 'directo' ? 'Cuota Mensual Estimada' : 'Cuota Mensual Total Estimada'}
              </span>
              <div className="font-manrope font-extrabold text-2xl sm:text-3xl lg:text-4xl text-[#1154FF] dark:text-[#38BDF8] mt-1 leading-tight tabular-nums">
                {activeCurrency} {calculation.monthlyTotal.toLocaleString('en-US')}
                <span className="text-xs font-medium text-slate-400"> / mes</span>
              </div>
            </div>

            <div className="space-y-2 py-3 border-y border-[#E5E7EB] dark:border-white/[0.08] text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Inicial Requerida ({initialPct}%):</span>
                <span className="font-manrope font-bold text-[#202020] dark:text-white">
                  {activeCurrency} {initialAmount.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Saldo a Financiar:</span>
                <span className="font-manrope font-bold text-[#202020] dark:text-white">
                  {activeCurrency} {loanAmount.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Número de Cuotas:</span>
                <span className="font-manrope font-bold text-[#202020] dark:text-white">
                  {calculation.months} {mode === 'directo' ? 'fijas' : `(${bankYears} años)`}
                </span>
              </div>

              {mode === 'bancario' && (
                <div className="pt-2 mt-2 border-t border-dashed border-[#E5E7EB] dark:border-white/[0.08] space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Cuota Capital + Interés (TEA {teaPct.toFixed(1)}%):</span>
                    <span className="font-semibold text-[#202020] dark:text-slate-200">
                      {activeCurrency} {calculation.baseInstallment.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Seguro de Desgravamen ({desgravamenPct.toFixed(3)}%):</span>
                    <span className="font-semibold text-[#202020] dark:text-slate-200">
                      {activeCurrency} {calculation.desgravamenMonthly.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Seguro contra Todo Riesgo ({riskInsurancePct.toFixed(3)}%):</span>
                    <span className="font-semibold text-[#202020] dark:text-slate-200">
                      {activeCurrency} {calculation.riskMonthly.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSendToWhatsApp}
              className="w-full py-3 px-4 rounded-xl bg-[#1154FF] hover:bg-[#0c43cc] text-white font-semibold text-xs sm:text-[13px] flex items-center justify-center gap-2 shadow-md shadow-blue-500/25 transition-all transform active:scale-98 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 fill-white text-[#1154FF]" />
              <span>Solicitar este Cronograma por WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
