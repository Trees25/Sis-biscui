import { useState } from 'react';
import { useData } from '../../context/DataContext';
import {
  formatTipo,
  formatQuantity,
  normalizeWeight,
  getTareByTipo,
  calculateNetWeight,
  calculateMultiContainerNetWeight,
  getContainerPluralLabel,
  isWeightProduct
} from '../../utils/formatters';
import BajasYDevolucionesHistory from '../../components/common/BajasYDevolucionesHistory';
import ContainerWeightInput from '../../components/common/ContainerWeightInput';

const BranchStockView = ({ adminSelectedBranchId }) => {
  const {
    categories,
    productos,
    stockData,
    user,
    branchStockSearch,
    setBranchStockSearch,
    sucursales,
    handleSaveInventory,
    openBajaModal,
    openDevolucionModal,
    showToast
  } = useData();

  const targetBranchId = adminSelectedBranchId || user?.sucursal_id;
  const myBranch = (sucursales || []).find(s => s.id === targetBranchId);
  const canTakeInventory = adminSelectedBranchId ? true : myBranch?.inventario_habilitado;

  const [stockSubTab, setStockSubTab] = useState('stock'); // 'stock' or 'historial'
  const [inventoryMode, setInventoryMode] = useState(false);
  const [inventoryActionMode, setInventoryActionMode] = useState('sumar'); // 'sumar' | 'fijar'
  const [inventoryForm, setInventoryForm] = useState({});

  const [branchStockCategoryFilter, setBranchStockCategoryFilter] = useState('Todos');
  const [branchStockFormatFilter, setBranchStockFormatFilter] = useState('Todos');

  const onSave = () => {
    const entries = Object.entries(inventoryForm).filter(([, val]) => {
      if (val === undefined || val === null) return false;
      if (Array.isArray(val)) {
        // En modo 'fijar' permitir 0 envases (array vacío) para poner en 0 el stock;
        // en modo 'sumar' exigir al menos 1 envase.
        return inventoryActionMode === 'fijar' ? true : val.length > 0;
      }
      if (val === '') return false;
      const num = Number(val.toString().replace(',', '.'));
      if (isNaN(num)) return false;
      return inventoryActionMode === 'fijar' ? num >= 0 : num !== 0;
    });

    // Validar que ningún producto con envases tenga casillas de peso incompletas
    for (const [pId, val] of entries) {
      if (Array.isArray(val) && val.length > 0) {
        const prod = productos.find(x => x.id === Number(pId));
        const calc = calculateMultiContainerNetWeight(val, prod?.tipo);
        if (calc.hasEmpty) {
          showToast(
            `Completá el peso bruto de todos los envases cargados en "${prod?.nombre || 'Producto'}" (o ajustá la cantidad de envases).`,
            'warning'
          );
          return;
        }
      }
    }

    const items = entries.map(([pId, enteredVal]) => {
      const prod = productos.find(x => x.id === Number(pId));
      const isW = isWeightProduct(prod);
      const tareVal = getTareByTipo(prod?.tipo);
      const sData = stockData.find(
        s => s.producto_id === Number(pId) && s.sucursal_id === targetBranchId && s.es_evento === false
      );
      const current = sData ? Number(sData.cantidad) : 0;

      let netAmount;
      let detalle =
        inventoryActionMode === 'fijar'
          ? 'Fijación de inventario en sucursal'
          : 'Carga de inventario general de sucursal';

      if (isW && tareVal > 0 && Array.isArray(enteredVal)) {
        const calc = calculateMultiContainerNetWeight(enteredVal, prod?.tipo);
        netAmount = calc.net;
        const pluralLabel = getContainerPluralLabel(prod?.tipo);
        const actionLabel = inventoryActionMode === 'fijar' ? 'Stock fijado' : 'Stock sumado';
        detalle =
          calc.filledCount === 0
            ? `${actionLabel} (0 ${pluralLabel})`
            : `${actionLabel} (${calc.filledCount} ${pluralLabel}: bruto ${calc.gross.toFixed(3)} kg, tara ${calc.tare.toFixed(3)} kg)`;
      } else if (isW) {
        const calc = calculateNetWeight(enteredVal, prod?.tipo, true, 1);
        netAmount = calc.net;
      } else {
        netAmount = Number(enteredVal.toString().replace(',', '.'));
      }

      const finalQty =
        inventoryActionMode === 'fijar'
          ? (isW ? Number(Math.max(0, netAmount).toFixed(3)) : Math.max(0, netAmount))
          : (isW ? Number(Math.max(0, current + netAmount).toFixed(3)) : Math.max(0, current + netAmount));

      return { producto_id: Number(pId), cantidad: finalQty, sucursal_id: targetBranchId, detalle };
    });

    if (items.length === 0) {
      showToast(
        inventoryActionMode === 'fijar'
          ? 'No ingresaste cantidades para fijar en el stock.'
          : 'No ingresaste cantidades para sumar al stock.',
        'warning'
      );
      return;
    }

    handleSaveInventory(items).then(() => {
      setInventoryForm({});
      setInventoryMode(false);
    });
  };

  return <div className="glass-card">
      <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '1.5rem',
      flexWrap: 'wrap',
      gap: '1rem'
    }}>
        <div>
          <h3 className="section-title" style={{
            margin: 0,
            border: 'none'
          }}>Stock Actual en {adminSelectedBranchId ? myBranch?.nombre : 'mi Sucursal'}</h3>
          {inventoryMode && (
            <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.85rem', color: 'var(--text-light)' }}>
              Para helados en vasquetas o baldes, indicá <strong>cuántos envases</strong> tenés y el <strong>peso bruto de cada uno</strong> (ej: <strong>5600</strong> = 5.600 kg). El sistema <strong>descuenta automáticamente la tara por cada envase</strong>.
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Subtabs: Stock vs Historial */}
          <div style={{
            display: 'flex',
            background: 'rgba(0,0,0,0.05)',
            padding: '3px',
            borderRadius: '8px'
          }}>
            <button
              type="button"
              className={`btn btn-sm ${stockSubTab === 'stock' ? 'btn-primary' : 'btn-outline'}`}
              style={{ border: 'none', padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
              onClick={() => setStockSubTab('stock')}
            >
              📦 Stock Actual
            </button>
            <button
              type="button"
              className={`btn btn-sm ${stockSubTab === 'historial' ? 'btn-primary' : 'btn-outline'}`}
              style={{ border: 'none', padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
              onClick={() => setStockSubTab('historial')}
            >
              📜 Historial Bajas / Devoluciones
            </button>
          </div>

          {!inventoryMode && stockSubTab === 'stock' && (
            <>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => openBajaModal(null, targetBranchId)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                title="Eliminar kilos por vencimiento, lote malo o incidencia"
              >
                <span>🗑️</span> Baja / Descarte
              </button>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openDevolucionModal(null, targetBranchId)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                title="Devolver helado a fábrica con observación"
              >
                <span>↩️</span> Devolver a Fábrica
              </button>
            </>
          )}

          {canTakeInventory && !inventoryMode && stockSubTab === 'stock' && (
            <button className="btn btn-outline btn-sm" onClick={() => {
              setInventoryForm({});
              setInventoryActionMode('sumar');
              setInventoryMode(true);
            }}>
              📋 Hacer Inventario
            </button>
          )}

          {inventoryMode && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{
                display: 'flex',
                background: 'rgba(0,0,0,0.05)',
                padding: '3px',
                borderRadius: '8px'
              }}>
                <button
                  type="button"
                  className={`btn btn-sm ${inventoryActionMode === 'sumar' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ border: 'none', padding: '0.3rem 0.7rem', fontSize: '0.78rem' }}
                  onClick={() => setInventoryActionMode('sumar')}
                >
                  ➕ Sumar al Stock
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${inventoryActionMode === 'fijar' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ border: 'none', padding: '0.3rem 0.7rem', fontSize: '0.78rem' }}
                  onClick={() => setInventoryActionMode('fijar')}
                >
                  ✏️ Fijar Stock Exacto
                </button>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => {
                setInventoryForm({});
                setInventoryMode(false);
              }}>Cancelar</button>
              <button className="btn btn-primary btn-sm" onClick={onSave}>
                Guardar Inventario
              </button>
            </div>
          )}
        </div>
      </div>

      {stockSubTab === 'historial' ? (
        <BajasYDevolucionesHistory defaultSucursalId={targetBranchId} />
      ) : (
        <>

      <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '1rem',
      marginBottom: '1.5rem',
      flexWrap: 'wrap'
    }}>
        <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        flex: '1 1 200px'
      }}>
          <span style={{
          fontSize: '0.85rem',
          color: 'var(--text-light)'
        }}>Buscar:</span>
          <input type="text" className="form-control" placeholder="🔍 Buscar por nombre..." value={branchStockSearch} onChange={e => setBranchStockSearch(e.target.value)} />
        </div>
        <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        flex: '1 1 200px'
      }}>
          <span style={{
          fontSize: '0.85rem',
          color: 'var(--text-light)'
        }}>Categoría:</span>
          <select className="form-control" value={branchStockCategoryFilter} onChange={e => setBranchStockCategoryFilter(e.target.value)}>
            <option value="Todos">Todas las Categorías</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {branchStockCategoryFilter === 'helados' && <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        flex: '1 1 200px'
      }}>
            <span style={{
          fontSize: '0.85rem',
          color: 'var(--text-light)'
        }}>Formato:</span>
            <select className="form-control" value={branchStockFormatFilter} onChange={e => setBranchStockFormatFilter(e.target.value)}>
              <option value="Todos">Todos</option>
              <option value="Vasqueta">Vasqueta</option>
              <option value="Balde">Balde (5L/10L)</option>
            </select>
          </div>}
      </div>

      {categories.filter(cat => branchStockCategoryFilter === 'Todos' || cat.id === branchStockCategoryFilter).map(cat => {
      let catProds = productos.filter(p => p.categoria === cat.id);
      if (branchStockSearch) {
        catProds = catProds.filter(p => p.nombre.toLowerCase().includes(branchStockSearch.toLowerCase()) || p.tipo && formatTipo(p.tipo).toLowerCase().includes(branchStockSearch.toLowerCase()));
      }
      if (cat.id === 'helados' && branchStockFormatFilter !== 'Todos') {
        if (branchStockFormatFilter === 'Vasqueta') {
          catProds = catProds.filter(p => p.tipo === 'vasqueta_5_6k');
        } else if (branchStockFormatFilter === 'Balde') {
          catProds = catProds.filter(p => p.tipo === 'balde_4k' || p.tipo === 'balde_8k');
        }
      }
      if (catProds.length === 0) return null;
      return <div key={cat.id} style={{
        marginBottom: '2rem'
      }}>
            <h4 style={{
          marginBottom: '1rem',
          borderBottom: '2px solid rgba(0,0,0,0.05)',
          paddingBottom: '0.5rem',
          color: 'var(--primary)'
        }}>
              {cat.name}
            </h4>
            <div className="items-grid">
              {catProds.map(p => {
                const sData = (stockData || []).find(s => s.producto_id === p.id && s.sucursal_id === targetBranchId && s.es_evento === false);
                const cantidadActual = sData ? Number(sData.cantidad) : 0;
                const isWeight = isWeightProduct(p);
                const tareVal = getTareByTipo(p.tipo);
                const usesContainers = isWeight && tareVal > 0;
                const enteredVal = inventoryForm[p.id];

                let calc = { gross: 0, tare: 0, net: 0, hasEmpty: false };
                let hasInput = false;
                if (usesContainers) {
                  if (Array.isArray(enteredVal)) {
                    calc = calculateMultiContainerNetWeight(enteredVal, p.tipo);
                    hasInput = inventoryActionMode === 'fijar' ? true : calc.filledCount > 0;
                  }
                } else if (isWeight) {
                  calc = calculateNetWeight(enteredVal, p.tipo, true, 1);
                  hasInput = enteredVal !== undefined && enteredVal !== '' && !isNaN(normalizeWeight(enteredVal)) && (inventoryActionMode === 'fijar' ? calc.gross >= 0 : calc.gross > 0);
                } else {
                  const parsedUnit = enteredVal !== undefined && enteredVal !== '' ? Number(enteredVal.toString().replace(',', '.')) : NaN;
                  calc = { gross: isNaN(parsedUnit) ? 0 : parsedUnit, tare: 0, net: isNaN(parsedUnit) ? 0 : parsedUnit };
                  hasInput = !isNaN(parsedUnit) && (inventoryActionMode === 'fijar' ? parsedUnit >= 0 : parsedUnit > 0);
                }

                const newTotal =
                  inventoryActionMode === 'fijar'
                    ? (isWeight ? Number(Math.max(0, calc.net).toFixed(3)) : Math.max(0, calc.net))
                    : (isWeight ? Number((cantidadActual + calc.net).toFixed(3)) : (cantidadActual + calc.net));

                return <div key={p.id} className="glass-card" style={{
            padding: '1.2rem',
            textAlign: 'center',
            position: 'relative',
            border: '1px solid rgba(0,0,0,0.05)'
          }}>
                  <div style={{
              position: 'absolute',
              top: '10px',
              right: '10px'
            }}>
                    <span className={`badge ${cantidadActual > 0 ? 'badge-activo' : 'badge-inactivo'}`} style={{
                fontSize: '0.65rem',
                padding: '0.2rem 0.5rem'
              }}>
                      {cantidadActual > 0 ? 'En Stock' : 'Sin Stock'}
                    </span>
                  </div>
                  <h4 style={{
              margin: '1rem 0 0.5rem 0',
              fontSize: '1.1rem'
            }}>{p.nombre}</h4>
                  <div style={{
              fontSize: '0.8rem',
              color: 'var(--text-light)',
              marginBottom: '0.4rem',
              textTransform: 'capitalize'
            }}>
                    {formatTipo(p.tipo)} {tareVal > 0 && <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600 }}>• Tara: {tareVal.toFixed(3)} kg</span>}
                  </div>

                  {inventoryMode ? (
                    <div style={{ marginTop: '0.5rem', textAlign: 'left' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginBottom: '6px' }}>
                        Stock actual: <strong>{formatQuantity(cantidadActual, p)}</strong>
                      </div>
                      {usesContainers ? (
                        <ContainerWeightInput
                          product={p}
                          weights={Array.isArray(enteredVal) ? enteredVal : null}
                          onChange={nextWeights => {
                            setInventoryForm(prev => {
                              const copy = { ...prev };
                              if (nextWeights === null) {
                                delete copy[p.id];
                              } else {
                                copy[p.id] = nextWeights;
                              }
                              return copy;
                            });
                          }}
                          allowEmptyState={true}
                          compact={true}
                        />
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {inventoryActionMode === 'sumar' && (
                            <span style={{ fontWeight: 'bold', color: 'var(--primary)', fontSize: '1.1rem' }}>+</span>
                          )}
                          <input
                            type="number"
                            step={isWeight ? "0.001" : "1"}
                            min="0"
                            className="form-control text-center"
                            value={enteredVal !== undefined && !Array.isArray(enteredVal) ? enteredVal : ''}
                            placeholder={isWeight ? "Peso (ej. 5600)" : "Ej. 5"}
                            onChange={e => setInventoryForm({ ...inventoryForm, [p.id]: e.target.value })}
                            onBlur={e => {
                              if (isWeight && e.target.value !== '') {
                                const norm = normalizeWeight(e.target.value);
                                setInventoryForm({ ...inventoryForm, [p.id]: norm });
                              }
                            }}
                            style={{ fontSize: '1.1rem', fontWeight: 'bold', flex: 1 }}
                          />
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginRight: '4px' }}>
                            {isWeight ? 'kg' : 'u'}
                          </span>
                        </div>
                      )}
                      {hasInput && !calc.hasEmpty ? (
                        <div style={{
                          marginTop: '6px',
                          fontSize: '0.78rem',
                          padding: '5px 8px',
                          background: 'rgba(46, 204, 113, 0.15)',
                          color: '#27ae60',
                          borderRadius: '6px',
                          fontWeight: 600,
                          textAlign: 'center'
                        }}>
                          ➡️ {inventoryActionMode === 'fijar' ? 'Nuevo Stock Fijado' : 'Nuevo Total'}: {formatQuantity(newTotal, p)}
                        </div>
                      ) : !hasInput ? (
                        <div style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-light)', textAlign: 'center' }}>
                          Sin cambios
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <div style={{
                        fontSize: '2rem',
                        fontWeight: 700,
                        color: cantidadActual > 0 ? 'var(--text-dark)' : 'var(--danger)',
                        marginBottom: '0.5rem'
                      }}>
                        {formatQuantity(cantidadActual, p)}
                      </div>
                      {cantidadActual > 0 && (
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center', marginTop: '0.4rem' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.5rem',
                              color: 'var(--danger)',
                              borderColor: 'rgba(220, 53, 69, 0.35)'
                            }}
                            onClick={() => openBajaModal(p.id, targetBranchId)}
                            title="Eliminar kilos por vencimiento, lote malo o descarte"
                          >
                            🗑️ Baja
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.5rem',
                              color: 'var(--primary)',
                              borderColor: 'rgba(52, 152, 219, 0.35)'
                            }}
                            onClick={() => openDevolucionModal(p.id, targetBranchId)}
                            title="Devolver helado a fábrica con observación"
                          >
                            ↩️ Devolver
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>;
              })}
            </div>
          </div>;
    })}
      </>
    )}
    </div>;
};
export default BranchStockView;
