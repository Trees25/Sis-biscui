import { useState } from 'react';
import { useData } from '../../context/DataContext';
import { supabase } from '../../supabaseClient';
import UnitCalculatorInput from '../../components/common/UnitCalculatorInput';
import ContainerWeightInput from '../../components/common/ContainerWeightInput';
import {
  formatQuantityShort,
  formatTipo,
  getTareByTipo,
  isWeightProduct,
  calculateMultiContainerNetWeight,
  getContainerPluralLabel
} from '../../utils/formatters';
import { validatePositiveId, validateNumber } from '../../utils/validators';

const BranchInventoryCheckView = () => {
  const { stockData, productos, categories, user, showToast, refreshStock, enforceRateLimit } = useData();
  const [adjustedStock, setAdjustedStock] = useState({});
  const [adjustedWeights, setAdjustedWeights] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('Todos');

  const myStock = (stockData || []).filter(s => s.sucursal_id === user.sucursal_id && !s.es_evento);

  const modifiedCount =
    Object.values(adjustedStock).filter(v => v !== '' && v !== undefined && v !== null).length +
    Object.values(adjustedWeights).filter(v => v !== null && v !== undefined).length;

  const handleSubmit = async () => {
    setLoading(true);
    try {
      // 1. Validar que ningún producto con envases tenga pesos incompletos antes de guardar
      const containerEntries = Object.entries(adjustedWeights).filter(([, w]) => w !== null && w !== undefined);
      for (const [prodIdStr, weightsArr] of containerEntries) {
        const pId = validatePositiveId(prodIdStr, 'Producto');
        const prod = productos.find(p => p.id === pId);
        const calc = calculateMultiContainerNetWeight(weightsArr, prod?.tipo);
        if (calc.hasEmpty) {
          showToast(
            `Completá el peso bruto de todos los envases cargados en "${prod?.nombre || 'Producto'}" (o ajustá la cantidad de envases).`,
            'warning'
          );
          setLoading(false);
          return;
        }
      }

      if (enforceRateLimit) await enforceRateLimit('forms');
      const stockUpserts = [];
      const auditInserts = [];

      // 2. Procesar productos por envases individuales (vasquetas / baldes con tara automática)
      for (const [prodIdStr, weightsArr] of containerEntries) {
        const pId = validatePositiveId(prodIdStr, 'Producto');
        const prod = productos.find(p => p.id === pId);
        const calc = calculateMultiContainerNetWeight(weightsArr, prod?.tipo);
        const validRealQty = validateNumber(calc.net, `Stock de ${prod?.nombre || 'producto'}`, {
          min: 0,
          max: 100000,
          allowDecimals: true
        });
        const currentStockItem = myStock.find(s => s.producto_id === pId);
        const currentQty = currentStockItem ? Number(currentStockItem.cantidad) : 0;
        const diff = Number((validRealQty - currentQty).toFixed(3));

        if (diff !== 0) {
          const pluralLabel = getContainerPluralLabel(prod?.tipo);
          const detailText =
            calc.filledCount === 0
              ? `Ajuste semanal de inventario (0 ${pluralLabel})`
              : `Ajuste semanal (${calc.filledCount} ${pluralLabel}: bruto ${calc.gross.toFixed(3)} kg, tara ${calc.tare.toFixed(3)} kg)`;

          stockUpserts.push({
            sucursal_id: user.sucursal_id,
            producto_id: pId,
            cantidad: validRealQty,
            es_evento: false
          });

          auditInserts.push({
            sucursal_id: user.sucursal_id,
            producto_id: pId,
            usuario_id: user?.auth_id || null,
            tipo_movimiento: diff > 0 ? 'sobrante_inventario' : 'merma_inventario',
            cantidad: diff,
            stock_resultante: validRealQty,
            detalle: detailText
          });
        }
      }

      // 3. Procesar productos sin envase/tara (unidades, frutas/verduras, otros pesos directos)
      for (const [prodIdStr, realQty] of Object.entries(adjustedStock)) {
        if (realQty === '' || realQty === undefined || realQty === null) continue;
        if (adjustedWeights[prodIdStr] !== undefined && adjustedWeights[prodIdStr] !== null) continue;
        const pId = validatePositiveId(prodIdStr, 'Producto');
        const prod = productos.find(p => p.id === pId);
        const isWeight = isWeightProduct(prod);
        const validRealQty = validateNumber(realQty, `Stock de ${prod?.nombre || 'producto'}`, {
          min: 0,
          max: 100000,
          allowDecimals: isWeight
        });
        const currentStockItem = myStock.find(s => s.producto_id === pId);
        const currentQty = currentStockItem ? Number(currentStockItem.cantidad) : 0;

        const diff = Number((validRealQty - currentQty).toFixed(3));

        if (diff !== 0) {
          stockUpserts.push({
            sucursal_id: user.sucursal_id,
            producto_id: pId,
            cantidad: validRealQty,
            es_evento: false
          });

          auditInserts.push({
            sucursal_id: user.sucursal_id,
            producto_id: pId,
            usuario_id: user?.auth_id || null,
            tipo_movimiento: diff > 0 ? 'sobrante_inventario' : 'merma_inventario',
            cantidad: diff,
            stock_resultante: validRealQty,
            detalle: 'Ajuste semanal de inventario'
          });
        }
      }

      if (stockUpserts.length === 0) {
        showToast('No se detectaron diferencias respecto al stock actual.', 'warning');
        setLoading(false);
        return;
      }

      const { error: upsertErr } = await supabase
        .from('stock_sucursales')
        .upsert(stockUpserts, { onConflict: 'sucursal_id,producto_id,es_evento' });
      if (upsertErr) throw upsertErr;

      if (auditInserts.length > 0) {
        const { error: auditErr } = await supabase
          .from('historial_movimientos')
          .insert(auditInserts);
        if (auditErr) throw auditErr;
      }

      showToast('Inventario ajustado y guardado correctamente.');
      setAdjustedStock({});
      setAdjustedWeights({});
      await refreshStock();
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <h2>Control de Inventario Semanal</h2>
        <button
          className="btn btn-primary btn-sm"
          onClick={handleSubmit}
          disabled={loading || modifiedCount === 0}
        >
          {loading ? 'Guardando...' : `Guardar Ajuste de Inventario${modifiedCount > 0 ? ` (${modifiedCount})` : ''}`}
        </button>
      </div>
      <div className="card-body">
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', backgroundColor: '#f9fafb', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 200px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Buscar:</span>
            <input
              type="text"
              className="form-control"
              placeholder="Ej. Chocolate..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 200px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Categoría:</span>
            <select
              className="form-control"
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
            >
              <option value="">Todas las Categorías</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          {selectedCategory === 'helados' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 200px' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Formato:</span>
              <select
                className="form-control"
                value={selectedFormat}
                onChange={e => setSelectedFormat(e.target.value)}
              >
                <option value="Todos">Todos</option>
                <option value="Vasqueta">Vasqueta</option>
                <option value="Balde">Balde (5L/10L)</option>
              </select>
            </div>
          )}
        </div>
        <p style={{ marginBottom: '1rem', color: 'var(--text-light)', fontSize: '0.9rem' }}>
          Para helados en <strong>vasquetas o baldes</strong>, indicá cuántos envases tenés de ese sabor y cargá el <strong>peso bruto de cada uno</strong> en balanza (ej: <strong>5600</strong> = 5.600 kg): el sistema descuenta automáticamente la tara de cada envase. Dejá sin modificar los productos que no quieras ajustar.
        </p>

        <div className="table-container" style={{ marginBottom: '1.5rem' }}>
          <table>
            <thead>
              <tr>
                <th>Producto / Sabor</th>
                <th style={{ textAlign: 'center', width: '150px' }}>Stock Teórico (Sistema)</th>
                <th style={{ textAlign: 'center', minWidth: '290px', width: '340px' }}>Stock Real (Envases / Balanza)</th>
              </tr>
            </thead>
            <tbody>
              {productos.filter(p => {
                if (selectedCategory && p.categoria !== selectedCategory) return false;
                if (searchQuery && !p.nombre.toLowerCase().includes(searchQuery.toLowerCase())) return false;

                if (selectedCategory === 'helados' && selectedFormat !== 'Todos') {
                  if (selectedFormat === 'Vasqueta' && p.tipo !== 'vasqueta_5_6k') return false;
                  if (selectedFormat === 'Balde' && p.tipo !== 'balde_4k' && p.tipo !== 'balde_8k') return false;
                }

                return true;
              }).map(prod => {
                const stockItem = myStock.find(s => s.producto_id === prod.id);
                const currentQty = stockItem ? Number(stockItem.cantidad) : 0;
                const isWeight = isWeightProduct(prod);
                const tareVal = getTareByTipo(prod.tipo);
                const usesContainers = isWeight && tareVal > 0;
                const rowWeights = adjustedWeights[prod.id];
                const isRowModified = usesContainers && rowWeights !== null && rowWeights !== undefined;
                const containerCalc = isRowModified ? calculateMultiContainerNetWeight(rowWeights, prod.tipo) : null;
                const rowDiff = isRowModified && !containerCalc.hasEmpty
                  ? Number((containerCalc.net - currentQty).toFixed(3))
                  : null;

                return (
                  <tr key={prod.id}>
                    <td style={{ verticalAlign: 'top' }}>
                      <strong>{prod.nombre}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', textTransform: 'capitalize' }}>
                        {prod.tipo ? `${formatTipo(prod.tipo)} • ` : ''}{prod.categoria?.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', color: 'var(--text-light)', verticalAlign: 'top', fontWeight: 600 }}>
                      {formatQuantityShort(currentQty, prod)}
                    </td>
                    <td style={{ verticalAlign: 'top' }}>
                      {usesContainers ? (
                        <div>
                          <ContainerWeightInput
                            product={prod}
                            weights={rowWeights}
                            onChange={nextWeights => {
                              setAdjustedWeights(prev => {
                                const copy = { ...prev };
                                if (nextWeights === null) {
                                  delete copy[prod.id];
                                } else {
                                  copy[prod.id] = nextWeights;
                                }
                                return copy;
                              });
                            }}
                            allowEmptyState={true}
                            compact={true}
                            disabled={loading}
                          />
                          {rowDiff !== null && (
                            <div
                              style={{
                                marginTop: '4px',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                textAlign: 'right',
                                color: rowDiff > 0 ? '#27ae60' : rowDiff < 0 ? 'var(--danger)' : 'var(--text-light)'
                              }}
                            >
                              {rowDiff === 0
                                ? 'Sin diferencia con el sistema'
                                : `Diferencia: ${rowDiff > 0 ? '+' : ''}${rowDiff.toFixed(3)} kg`}
                            </div>
                          )}
                        </div>
                      ) : (
                        <UnitCalculatorInput
                          value={adjustedStock[prod.id] !== undefined ? adjustedStock[prod.id] : ''}
                          onChange={val => setAdjustedStock(prev => {
                            const copy = { ...prev };
                            if (val === '' || val === null || val === undefined) {
                              delete copy[prod.id];
                            } else {
                              copy[prod.id] = val;
                            }
                            return copy;
                          })}
                          product={prod}
                          placeholder="Cantidad Real"
                          min={0}
                          disabled={loading}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={loading || modifiedCount === 0}
          style={{ width: '100%', padding: '1rem', fontSize: '1.1rem' }}
        >
          {loading ? 'Guardando...' : 'Guardar Ajuste de Inventario'}
        </button>
      </div>
    </div>
  );
};

export default BranchInventoryCheckView;
