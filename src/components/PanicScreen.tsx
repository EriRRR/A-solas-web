import React, { useRef, useState } from 'react';
import type { PanicModeType } from '../types/asolas';

interface Props {
  mode: PanicModeType;
  onExit: () => void;
}

export const PanicScreen: React.FC<Props> = ({ mode, onExit }) => {
  const [display, setDisplay] = useState('0');
  const [prev, setPrev] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [fresh, setFresh] = useState(true);
  const [notesText, setNotesText] = useState(
    'Lista de compras\n- Leche de almendra\n- Café en grano\n- Fruta fresca\n- Aceite de oliva\n\nPendientes semana\n- Revisar factura de luz\n- Llamar al taller el jueves'
  );
  const lastTapRef = useRef<number>(0);

  const handleSecretTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 380) {
      lastTapRef.current = 0;
      onExit();
      return;
    }
    lastTapRef.current = now;
  };

  const pressDigit = (d: string) => {
    if (fresh) {
      setDisplay(d === '.' ? '0.' : d);
      setFresh(false);
    } else {
      if (d === '.' && display.includes('.')) return;
      setDisplay((display === '0' && d !== '.' ? d : display + d).slice(0, 12));
    }
  };

  const applyOp = (nextOp: string) => {
    const val = parseFloat(display) || 0;
    if (prev !== null && op && !fresh) {
      let res = val;
      if (op === '+') res = prev + val;
      if (op === '-') res = prev - val;
      if (op === '×') res = prev * val;
      if (op === '÷') res = val === 0 ? 0 : prev / val;
      setPrev(res);
      setDisplay(String(Number(res.toFixed(6))));
    } else {
      setPrev(val);
    }
    setOp(nextOp);
    setFresh(true);
  };

  const equals = () => {
    if (prev === null || !op) return;
    const val = parseFloat(display) || 0;
    let res = val;
    if (op === '+') res = prev + val;
    if (op === '-') res = prev - val;
    if (op === '×') res = prev * val;
    if (op === '÷') res = val === 0 ? 0 : prev / val;
    setDisplay(String(Number(res.toFixed(6))));
    setPrev(null);
    setOp(null);
    setFresh(true);
  };

  if (mode === 'notes') {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe bg-[#FBF9F5] text-[#1C1B18] flex flex-col">
        <header className="px-5 py-3.5 border-b border-[#E7E2D8] flex items-center justify-between">
          <button
            type="button"
            onClick={handleSecretTap}
            title="Doble toque para volver"
            className="text-sm font-semibold text-[#A17816] min-h-[44px] px-2 flex items-center select-none"
          >
            Notas
          </button>
          <span className="text-xs text-[#7B766C]">Guardado localmente</span>
        </header>
        <div className="flex-1 p-5 max-w-2xl w-full mx-auto">
          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            className="w-full h-full min-h-[70dvh] bg-transparent resize-none text-base leading-relaxed focus:outline-none"
          />
        </div>
      </div>
    );
  }

  const keys = [
    ['AC', '±', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
  ];

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe bg-black text-white flex flex-col justify-end p-5">
      <div className="w-full max-w-sm mx-auto space-y-4">
        <button
          type="button"
          onClick={handleSecretTap}
          className="w-full text-right px-3 py-4 text-5xl font-light tracking-tight font-mono-num truncate select-none cursor-pointer"
          title="Doble toque en el resultado para regresar"
        >
          {display}
        </button>
        <div className="grid grid-cols-4 gap-3">
          {keys.flat().map((k) => {
            const isOp = ['÷', '×', '-', '+'].includes(k);
            const isTop = ['AC', '±', '%'].includes(k);
            return (
              <button
                key={k}
                onClick={() => {
                  if (k === 'AC') {
                    setDisplay('0');
                    setPrev(null);
                    setOp(null);
                    setFresh(true);
                  } else if (k === '±') {
                    setDisplay(String(-(parseFloat(display) || 0)));
                  } else if (k === '%') {
                    setDisplay(String((parseFloat(display) || 0) / 100));
                  } else if (isOp) {
                    applyOp(k);
                  } else {
                    pressDigit(k);
                  }
                }}
                className={`h-16 rounded-full text-2xl font-medium active:opacity-75 transition-opacity ${
                  isOp
                    ? 'bg-[#FF9F0A] text-white'
                    : isTop
                      ? 'bg-[#A5A5A5] text-black'
                      : 'bg-[#333333] text-white'
                }`}
              >
                {k}
              </button>
            );
          })}
          <button
            onClick={() => pressDigit('0')}
            className="col-span-2 h-16 rounded-full bg-[#333333] text-white text-2xl font-medium text-left pl-7 active:opacity-75"
          >
            0
          </button>
          <button
            onClick={() => pressDigit('.')}
            className="h-16 rounded-full bg-[#333333] text-white text-2xl font-medium active:opacity-75"
          >
            .
          </button>
          <button
            onClick={equals}
            className="h-16 rounded-full bg-[#FF9F0A] text-white text-2xl font-medium active:opacity-75"
          >
            =
          </button>
        </div>
      </div>
    </div>
  );
};
