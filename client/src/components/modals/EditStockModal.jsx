import { useState } from 'react';
import { useData } from '../../context/DataContext';
import {
  formatTipo,
  formatQuantity,
  normalizeWeight,
  getTareByTipo,
  calculateNetWeight,
  calculateMultiContainerNetWeight,
  isWeightProduct
} from '../../utils/formatters';
import ContainerWeightInput from '../common/ContainerWeightInput';

const EditStockModal = () => {
  const {
    setShowEditStockModal,
    handleSaveStockAdmin,
    editStockItemDetails = {},
    editStockForm = {},
    loading,
    productos = [],
    stockData = []
  } = useData();

  const prod = (productos || []).find(p => p.id === editStockForm?.producto_id);
  const isWeight = isWeightProduct(prod);
  const tareVal = prod ? getTareByTipo(prod?.tipo) : 0;
  const usesContainers = isWeight && tareVal > 0;

  const stockActual = editStockItemDetails?.stock_actual !== undefined
    ? Number(editStockItemDetails.stock_actual)
    : (stockData?.find(s => s.producto_id === editStockForm?.producto_id && s.sucursal_id === editStockForm?.sucursal_id && s.es_evento === editStockForm?.es_evento)?.cantidad || 0);

  const [mode, setMode] = useState('sumar'); // 'sumar' or 'fijar'
  const [inputValue, setInputValue] = useState('');
  const [inputWeights, setInputWeights] = useState(['']);
  const [errorMsg, setErrorMsg] = useState('');

  let calc = { gross: 0, tare: 0, net: 0, filledCount: 0, hasEmpty: false };
  let hasInput = false;

  if (usesContainers) {
    calc = calculateMultiContainerNetWeight(inputWeights, prod?.tipo);
    hasInput = calc.filledCount > 0 || (mode === 'fijar' && inputWeights.length === 0);
  } else if (isWeight) {
    calc = calculateNetWeight(inputValue, prod?.tipo, true, 1);
    hasInput = inputValue !== '' && !isNaN(normalizeWeight(inputValue)) && calc.gross > 0;
  } else {
    const parsed = Number(String(inputValue || '').replace(',', '.'));
    calc = { gross: isNaN(parsed) ? 0 : parsed, tare: 0, net: isNaN(parsed) ? 0 : parsed, filledCount: 0, hasEmpty: false };
    hasInput = inputValue !== '' && !isNaN(parsed) && (mode === 'fijar' ? parsed >= 0 : parsed > 0);
  }

  const resultStock = mode === 'sumar'
    ? (isWeight ? Number((stockActual + calc.net).toFixed(3)) : (stockActual + calc.net))
    : (isWeight ? Number(Math.max(0, calc.net).toFixed(3)) : Math.max(0, calc.net));

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (usesContainers && inputWeights.length > 0 && calc.hasEmpty) {
      // Si en modo 'sumar' no cargó absolutamente nada en el único casillero inicial, simplemente cerrar
      if (mode === 'sumar' && inputWeights.length === 1 && calc.filledCount === 0) {
        setShowEditStockModal(false);
        return;
      }
      setErrorMsg('Completá el peso bruto de todos los envases cargados (o reducí la cantidad de envases).');
      return;
    }

    if (!hasInput && mode === 'sumar') {
      setShowEditStockModal(false);
      return;
    }

    handleSaveStockAdmin({
      ...editStockForm,
      cantidad: resultStock
    });
  };

  return <div style={{
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    background: 'rgba(0,0,0,0.6)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1100,
    padding: '1rem',
    backdropFilter: 'blur(4px)',
    WebkitBackdropFilter: 'blur(4px)'
  }}>
    <div className="glass-card" style={{
      maxWidth: '460px',
      width: '100%',
      maxHeight: '90vh',
      overflowY: 'auto',
      background: 'rgba(255, 255, 255, 0.98)',
      color: '#000'
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.2rem',
        borderBottom: '1px solid rgba(0,0,0,0.1)',
        paddingBottom: '0.8rem'
      }}>
        <h3 style={{
          margin: 0,
          color: 'var(--text-dark)',
          fontFamily: 'Outfit'
        }}>Ajustar Stock</h3>
        <button type="button" className="btn btn-outline btn-sm" style={{
          borderColor: 'rgba(0,0,0,0.2)',
          color: 'var(--text-dark)'
        }} onClick={() => setShowEditStockModal(false)}>✕</button>
      </div>

      {errorMsg && (
        <div style={{
          background: 'rgba(231, 76, 60, 0.12)',
          color: '#c0392b',
          padding: '0.6rem 0.85rem',
          borderRadius: '8px',
          fontSize: '0.83rem',
          marginBottom: '1rem',
          border: '1px solid rgba(231, 76, 60, 0.3)'
        }}>
          ⚠️ {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{
          marginBottom: '1.2rem',
          fontSize: '0.9rem',
          background: 'rgba(0,0,0,0.03)',
          padding: '0.8rem',
          borderRadius: '8px'
        }}>
          <div><strong>Producto:</strong> {editStockItemDetails.producto_nombre} <span style={{
            color: 'var(--text-light)',
            fontSize: '0.8rem'
          }}>({formatTipo(editStockItemDetails.tipo)})</span></div>
          {tareVal > 0 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600, marginTop: '2px' }}>
              Envase: {formatTipo(prod?.tipo)} • Tara: {tareVal.toFixed(3)} kg c/u
            </div>
          )}
          <div><strong>Sucursal:</strong> {editStockItemDetails.sucursal_nombre}</div>
          <div><strong>Tipo de Stock:</strong> {editStockForm.es_evento ? 'Eventos' : 'Común'}</div>
          <div style={{ marginTop: '0.4rem', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: '0.4rem' }}>
            <strong>Stock Actual:</strong> <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
              {formatQuantity(stockActual, prod)}
            </span>
          </div>
        </div>

        {/* Mode Selector */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'sumar' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('sumar');
              setErrorMsg('');
            }}
          >
            ➕ Sumar al Stock
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'fijar' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('fijar');
              setErrorMsg('');
            }}
          >
            ✏️ Fijar Stock Exacto
          </button>
        </div>

        <div className="form-group">
          <label style={{
            color: 'var(--text-dark)',
            fontWeight: 600,
            display: 'block',
            marginBottom: '0.5rem'
          }}>
            {mode === 'sumar'
              ? `Cantidad a Sumar (${isWeight ? 'peso balanza' : 'unidades'})`
              : `Nuevo Stock Total (${isWeight ? 'kg' : 'unidades'})`}
          </label>

          {usesContainers ? (
            <ContainerWeightInput
              product={prod}
              weights={inputWeights}
              onChange={nextWeights => {
                setInputWeights(nextWeights || []);
                setErrorMsg('');
              }}
              allowEmptyState={false}
              compact={false}
              disabled={loading}
            />
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {mode === 'sumar' && <span style={{ fontWeight: 'bold', color: 'var(--primary)', fontSize: '1.2rem' }}>+</span>}
              <input
                type="number"
                step={isWeight ? "0.001" : "1"}
                className="form-control"
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                onBlur={e => {
                  if (isWeight && e.target.value !== '') {
                    const norm = normalizeWeight(e.target.value);
                    setInputValue(norm);
                  }
                }}
                placeholder={isWeight ? "Ej. 2 o 5600" : "Ej. 5"}
                required={mode === 'fijar'}
                style={{
                  border: '1px solid rgba(0,0,0,0.15)',
                  fontSize: '1.1rem',
                  fontWeight: 'bold',
                  flex: 1
                }}
                min="0"
              />
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-light)' }}>
                {isWeight ? 'kg' : 'u'}
              </span>
            </div>
          )}
        </div>

        {/* Live preview */}
        <div style={{
          marginBottom: '1.2rem',
          padding: '0.75rem',
          borderRadius: '8px',
          background: 'rgba(46, 204, 113, 0.12)',
          border: '1px solid rgba(46, 204, 113, 0.3)',
          fontSize: '0.9rem'
        }}>
          {mode === 'sumar' ? (
            <div>
              <div style={{ color: 'var(--text-light)', fontSize: '0.8rem' }}>
                {formatQuantity(stockActual, prod)} + {formatQuantity(calc.net, prod)}
              </div>
              <div style={{ fontWeight: 700, color: '#27ae60', marginTop: '2px' }}>
                ➡️ Resultado Final: {formatQuantity(resultStock, prod)}
              </div>
            </div>
          ) : (
            <div>
              <div style={{ fontWeight: 700, color: '#27ae60' }}>
                ➡️ Nuevo Stock Fijado: {formatQuantity(resultStock, prod)}
              </div>
            </div>
          )}
        </div>

        <button type="submit" className="btn btn-primary" style={{
          width: '100%'
        }} disabled={loading}>
          Guardar Stock
        </button>
      </form>
    </div>
  </div>;
};

export default EditStockModal;
