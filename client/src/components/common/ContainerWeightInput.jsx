import {
  formatTipo,
  normalizeWeight,
  calculateMultiContainerNetWeight,
  getContainerPluralLabel
} from '../../utils/formatters';

/**
 * Entrada de peso por múltiples envases (vasquetas / baldes), igual a Carga de Producción.
 * Permite indicar cuántos envases tiene un sabor y el peso bruto en balanza de cada uno,
 * descontando automáticamente la tara correspondiente por cada envase.
 */
const ContainerWeightInput = ({
  product,
  weights,
  onChange,
  allowEmptyState = false,
  compact = false,
  disabled = false,
  maxContainers = 50
}) => {
  const tipo = product?.tipo;
  const pluralLabel = getContainerPluralLabel(tipo);
  const isUntouched = allowEmptyState && (weights === null || weights === undefined);
  const currentWeights = Array.isArray(weights) ? weights : [];
  const containerCount = isUntouched ? '' : currentWeights.length;

  const calc = calculateMultiContainerNetWeight(currentWeights, tipo);

  const updateCount = (nextCountRaw) => {
    if (nextCountRaw === '' && allowEmptyState) {
      onChange(null);
      return;
    }
    const parsed = parseInt(nextCountRaw, 10);
    const count = Math.min(maxContainers, Math.max(0, isNaN(parsed) ? 0 : parsed));
    const next = [...currentWeights];
    while (next.length < count) next.push('');
    if (next.length > count) next.splice(count);
    onChange(next);
  };

  const handleStep = (delta) => {
    const base = isUntouched ? 0 : currentWeights.length;
    const nextCount = Math.min(maxContainers, Math.max(0, base + delta));
    updateCount(nextCount);
  };

  const handleWeightChange = (idx, rawValue) => {
    const next = [...currentWeights];
    next[idx] = rawValue;
    onChange(next);
  };

  const handleWeightBlur = (idx, rawValue) => {
    if (rawValue !== '' && rawValue !== null && rawValue !== undefined) {
      const norm = normalizeWeight(rawValue);
      const next = [...currentWeights];
      next[idx] = norm;
      onChange(next);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '6px' : '8px', textAlign: 'left' }}>
      {/* Selector de cantidad de envases */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: compact ? '0.8rem' : '0.85rem', color: 'var(--text-dark)', fontWeight: 600 }}>
          Cant. {pluralLabel}:
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={disabled || (isUntouched ? true : currentWeights.length <= 0)}
            onClick={() => handleStep(-1)}
            style={{ padding: '0.15rem 0.45rem', minHeight: 'unset', fontSize: '0.85rem', lineHeight: 1.2 }}
            title={`Quitar 1 ${formatTipo(tipo) || 'envase'}`}
          >
            −
          </button>
          <input
            type="number"
            min="0"
            max={maxContainers}
            step="1"
            disabled={disabled}
            className="form-control text-center"
            placeholder={allowEmptyState ? '—' : '0'}
            value={containerCount}
            onChange={e => updateCount(e.target.value)}
            style={{
              padding: compact ? '0.2rem 0.35rem' : '0.25rem 0.4rem',
              fontSize: compact ? '0.9rem' : '1rem',
              fontWeight: 700,
              width: '60px'
            }}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={disabled || (!isUntouched && currentWeights.length >= maxContainers)}
            onClick={() => handleStep(1)}
            style={{ padding: '0.15rem 0.45rem', minHeight: 'unset', fontSize: '0.85rem', lineHeight: 1.2 }}
            title={`Agregar 1 ${formatTipo(tipo) || 'envase'}`}
          >
            +
          </button>
        </div>

        {allowEmptyState && !isUntouched && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={disabled}
            onClick={() => onChange(null)}
            style={{
              padding: '0.15rem 0.45rem',
              minHeight: 'unset',
              fontSize: '0.72rem',
              color: 'var(--text-light)',
              marginLeft: 'auto'
            }}
            title="Descartar cambios en este producto"
          >
            ✕ Limpiar
          </button>
        )}
      </div>

      {/* Info de tara unitaria */}
      {calc.tarePerUnit > 0 && (
        <div style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
          Envase: <strong style={{ color: 'var(--text-dark)' }}>{formatTipo(tipo)}</strong> • Tara:{' '}
          <strong style={{ color: 'var(--primary)' }}>{calc.tarePerUnit.toFixed(3)} kg</strong> c/u
        </div>
      )}

      {/* Inputs individuales por cada envase */}
      {!isUntouched && currentWeights.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: '6px',
            maxHeight: compact ? '180px' : '210px',
            overflowY: 'auto',
            padding: '6px',
            background: 'rgba(0,0,0,0.025)',
            borderRadius: '8px',
            border: '1px solid rgba(0,0,0,0.06)'
          }}
        >
          {currentWeights.map((w, idx) => {
            const itemCalc = calc.perContainer[idx] || { gross: 0, net: 0, filled: false };
            const isBelowTare = itemCalc.filled && itemCalc.gross <= calc.tarePerUnit;
            return (
              <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.82rem', minWidth: '24px' }}>
                    #{idx + 1}
                  </span>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    disabled={disabled}
                    className="form-control text-center"
                    value={w}
                    placeholder="Peso (ej. 5600)"
                    onChange={e => handleWeightChange(idx, e.target.value)}
                    onBlur={e => handleWeightBlur(idx, e.target.value)}
                    style={{
                      padding: compact ? '0.25rem 0.4rem' : '0.35rem 0.5rem',
                      fontSize: compact ? '0.88rem' : '0.95rem',
                      fontWeight: 600,
                      flex: 1
                    }}
                  />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 600 }}>kg</span>
                </div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    textAlign: 'right',
                    paddingRight: '20px',
                    color: !itemCalc.filled
                      ? 'var(--text-light)'
                      : isBelowTare
                        ? '#d97706'
                        : '#27ae60',
                    fontWeight: itemCalc.filled ? 600 : 400
                  }}
                >
                  {!itemCalc.filled
                    ? 'Ingresar peso bruto'
                    : `Neto: ${itemCalc.net.toFixed(3)} kg (−${calc.tarePerUnit.toFixed(3)} tara)`}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resumen en vivo de bruto, tara total y neto */}
      {!isUntouched && (
        <div
          style={{
            fontSize: '0.75rem',
            padding: '5px 8px',
            borderRadius: '6px',
            background: calc.hasEmpty ? 'rgba(243, 156, 18, 0.12)' : 'rgba(46, 204, 113, 0.12)',
            border: calc.hasEmpty ? '1px solid rgba(243, 156, 18, 0.3)' : '1px solid rgba(46, 204, 113, 0.25)',
            color: 'var(--text-dark)'
          }}
        >
          {currentWeights.length === 0 ? (
            <div style={{ fontWeight: 600, color: '#27ae60' }}>
              0 {pluralLabel} → Neto: <strong>0.000 kg</strong>
            </div>
          ) : (
            <>
              <div>
                Bruto: <strong>{calc.gross.toFixed(3)} kg</strong> − Tara ({calc.filledCount} × {calc.tarePerUnit.toFixed(3)} ={' '}
                <strong>{calc.tare.toFixed(3)} kg</strong>)
              </div>
              <div style={{ fontWeight: 700, color: '#27ae60', marginTop: '2px' }}>
                Total Neto: {calc.net.toFixed(3)} kg
              </div>
              {calc.hasEmpty && (
                <div style={{ color: '#b45309', fontWeight: 600, marginTop: '2px' }}>
                  ⚠️ Falta cargar el peso de {calc.totalCount - calc.filledCount}{' '}
                  {calc.totalCount - calc.filledCount === 1 ? 'envase' : 'envases'}.
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default ContainerWeightInput;
