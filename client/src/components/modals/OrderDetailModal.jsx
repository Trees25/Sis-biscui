import { useData } from '../../context/DataContext';
import UnitCalculatorInput from '../common/UnitCalculatorInput';
import ContainerWeightInput from '../common/ContainerWeightInput';
import {
  formatDate,
  getTareByTipo,
  isWeightProduct,
  getContainerPluralLabel
} from '../../utils/formatters';

const OrderDetailModal = () => {
  const {
    selectedPedido,
    setSelectedPedido,
    setPrepareStockSource,
    getBadgeClass,
    translateState,
    productos,
    formatQuantityShort,
    user,
    prepareStockSource,
    handlePrepareOrder,
    loading,
    loadItems,
    setLoadItems,
    formatTipo,
    formatQuantity,
    product,
    handleConfirmLoad,
    setShowLossModal,
    handleMarkDelivered,
    receiveItems,
    setReceiveItems,
    receiveReasons,
    setReceiveReasons,
    handleConfirmReceive
  } = useData();

  const isPendingReception = selectedPedido.estado !== 'entregado' && selectedPedido.estado !== 'con_discrepancia';
  const hasContainerItems = (selectedPedido.items || []).some(it => {
    const prod = productos.find(p => p.id === it.producto_id) || it;
    return isWeightProduct(prod) && getTareByTipo(prod?.tipo) > 0;
  });

  return <div style={{
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    padding: '1rem',
    overflowY: 'auto'
  }}>
            <div className="glass-card" style={{
      maxWidth: hasContainerItems && isPendingReception ? '760px' : '640px',
      width: '100%',
      maxHeight: '90vh',
      overflowY: 'auto'
    }}>
              <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.5rem'
      }}>
                <h2 style={{
          margin: 0
        }}>Pedido #{selectedPedido.id}</h2>
                <button className="btn btn-outline btn-sm" onClick={() => {
          setSelectedPedido(null);
          setPrepareStockSource('evento');
        }}>Cerrar</button>
              </div>

              <div style={{
        marginBottom: '1.2rem',
        display: 'flex',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
        fontSize: '0.85rem',
        color: 'var(--text-light)'
      }}>
                <div>
                  <strong>Destino:</strong> {selectedPedido.destino_nombre}<br />
                  <strong>Estado:</strong> <span className={getBadgeClass(selectedPedido.estado)}>{translateState(selectedPedido.estado)}</span>
                </div>
                <div>
                  <strong>Solicitado por:</strong> {selectedPedido.creado_por_nombre || 'N/D'}<br />
                  <strong>Fecha:</strong> {formatDate(selectedPedido.created_at || selectedPedido.fecha_solicitud)}
                </div>
              </div>

              {isPendingReception && hasContainerItems && (
                <div style={{
                  marginBottom: '1rem',
                  padding: '0.7rem 0.9rem',
                  borderRadius: '10px',
                  background: 'rgba(52, 152, 219, 0.08)',
                  border: '1px solid rgba(52, 152, 219, 0.25)',
                  fontSize: '0.82rem',
                  color: 'var(--text-dark)',
                  lineHeight: 1.4
                }}>
                  ⚖️ <strong>Descuento automático de tara:</strong> para vasquetas y baldes, ingresá el <strong>peso bruto de balanza de cada envase</strong> (ej: <strong>5600</strong> = 5.600 kg). El sistema descuenta automáticamente la tara de cada envase (Vasqueta: 0.630 kg • Balde 5L: 0.190 kg • Balde 10L: 0.270 kg) antes de sumar a tu stock y descontar de Fábrica.
                </div>
              )}

              {/* Items Table */}
              <div className="table-container" style={{
        marginBottom: '1.5rem'
      }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center', width: '105px' }}>Cant. Pedida</th>
                      <th>Producto / Sabor</th>
                      <th style={{ textAlign: 'center', minWidth: hasContainerItems && isPendingReception ? '270px' : '160px' }}>
                        {hasContainerItems && isPendingReception ? 'Envases / Peso Recibido' : 'Peso Recibido'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPedido.items.map(it => {
                      const prod = productos.find(p => p.id === it.producto_id) || it;
                      const isHelado = prod?.categoria === 'helados';
                      const usesContainers = isWeightProduct(prod) && getTareByTipo(prod?.tipo) > 0;
                      const qtyRequestedLabel = usesContainers
                        ? `${it.cantidad_solicitada} ${getContainerPluralLabel(prod?.tipo)}`
                        : (isHelado ? it.cantidad_solicitada : formatQuantityShort(it.cantidad_solicitada, prod));
                      const expectedContainers = it.cantidad_cargada > 0
                        ? it.cantidad_cargada
                        : (it.cantidad_preparada > 0 ? it.cantidad_preparada : it.cantidad_solicitada);
                      const currentWeights = Array.isArray(receiveItems[it.producto_id]) ? receiveItems[it.producto_id] : [];

                      return (
                        <tr key={it.producto_id}>
                          <td style={{ textAlign: 'center', fontWeight: 600, verticalAlign: 'top' }}>{qtyRequestedLabel}</td>
                          <td style={{ verticalAlign: 'top' }}>
                            <strong>{it.producto_nombre}</strong>
                            {prod?.tipo && (
                              <div style={{ fontSize: '0.76rem', color: 'var(--text-light)', textTransform: 'capitalize' }}>
                                {formatTipo(prod.tipo)}
                              </div>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', verticalAlign: 'top' }}>
                            {!isPendingReception ? (
                              formatQuantityShort(it.cantidad_recibida, prod)
                            ) : usesContainers ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <ContainerWeightInput
                                  product={prod}
                                  weights={currentWeights}
                                  onChange={nextWeights => {
                                    setReceiveItems(prev => ({
                                      ...prev,
                                      [it.producto_id]: nextWeights || []
                                    }));
                                  }}
                                  allowEmptyState={false}
                                  compact={true}
                                  disabled={loading}
                                />
                                {currentWeights.length !== Math.round(Number(expectedContainers) || 0) && (
                                  <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Motivo de dif. de envases (opcional)"
                                    style={{ fontSize: '0.8rem', padding: '0.4rem' }}
                                    value={receiveReasons[it.producto_id] || ''}
                                    onChange={e => setReceiveReasons(prev => ({ ...prev, [it.producto_id]: e.target.value }))}
                                  />
                                )}
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <UnitCalculatorInput 
                                value={receiveItems[it.producto_id] !== undefined ? receiveItems[it.producto_id] : ''} 
                                onChange={val => {
                                  setReceiveItems(prev => ({
                                    ...prev,
                                    [it.producto_id]: val
                                  }));
                                }} 
                                product={prod} 
                                placeholder={isHelado ? "Ej: 4200 (gr)" : "Recibido"} 
                                min={0} 
                              />
                              {!isHelado && (receiveItems[it.producto_id] ?? it.cantidad_solicitada) !== it.cantidad_solicitada && (
                                <input type="text" className="form-control" placeholder="Motivo de dif." style={{ fontSize: '0.8rem', padding: '0.4rem' }} value={receiveReasons[it.producto_id] || ''} onChange={e => setReceiveReasons(prev => ({ ...prev, [it.producto_id]: e.target.value }))} required />
                              )}
                            </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              
              {/* Confirm Receipt Button */}
              {isPendingReception && (
                <div style={{ marginTop: '1rem' }}>
                  <button className="btn btn-success" onClick={handleConfirmReceive} disabled={loading} style={{ width: '100%', fontWeight: 600, padding: '0.8rem' }}>
                    Confirmar Recepción y Actualizar Stock
                  </button>
                </div>
              )}

              {/* Discrepancias / Pérdidas */}
              {selectedPedido.discrepancias && selectedPedido.discrepancias.length > 0 && (
                <div style={{ marginBottom: '1.5rem', background: 'rgba(255, 71, 87, 0.05)', border: '1px solid rgba(255, 71, 87, 0.2)', padding: '1rem', borderRadius: '12px' }}>
                  <h4 style={{ color: 'var(--danger)', marginBottom: '0.8rem', fontSize: '0.95rem' }}>
                    ⚠️ Pérdidas y Diferencias Registradas
                  </h4>
                  <div className="table-container">
                    <table style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Producto</th>
                          <th>Cant. Perdida</th>
                          <th>Motivo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPedido.discrepancias.map(disc => (
                          <tr key={disc.id}>
                            <td style={{ fontSize: '0.8rem' }}>{new Date(disc.fecha).toLocaleDateString()}</td>
                            <td><strong>{disc.producto_nombre}</strong></td>
                            <td style={{ color: 'var(--danger)', fontWeight: 600 }}>
                              {formatQuantityShort(disc.cantidad_perdida, productos.find(p => p.id === disc.producto_id))}
                            </td>
                            <td style={{ fontSize: '0.85rem' }}>{disc.motivo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ACTION: PREPARE ORDER (Transportista / Heladero for event orders) */}
              {(user.rol === 'transportista' || user.rol === 'heladero' && selectedPedido.es_evento) && selectedPedido.estado === 'solicitado' && <div>
                  {selectedPedido.es_evento && <div style={{
          marginBottom: '1.2rem',
          padding: '1rem',
          background: 'rgba(0, 0, 0, 0.02)',
          borderRadius: '10px',
          border: '1px solid rgba(0, 0, 0, 0.06)'
        }}>
                      <label style={{
            fontSize: '0.85rem',
            fontWeight: 600,
            color: 'var(--text-dark)',
            display: 'block',
            marginBottom: '0.5rem'
          }}>
                        📦 Seleccionar Origen del Stock para Descontar:
                      </label>
                      <select className="form-control" value={prepareStockSource} onChange={e => setPrepareStockSource(e.target.value)} style={{
            background: 'var(--input-bg)',
            border: '1px solid rgba(0, 0, 0, 0.1)',
            color: 'var(--text-dark)',
            borderRadius: '8px',
            padding: '0.55rem',
            fontSize: '0.9rem',
            width: '100%',
            fontWeight: 600
          }}>
                        <option value="evento">🎉 Stock de Eventos (Fabricación para eventos)</option>
                        <option value="comun">📦 Stock Común / Regular (Sucursales)</option>
                      </select>
                    </div>}
                  <div className="warning-banner">
                    💡 Al presionar "Confirmar Preparación", se descontará la cantidad del stock en fábrica y quedará listo para ser cargado y enviado.
                  </div>
                  <button className="btn btn-success" onClick={handlePrepareOrder} disabled={loading} style={{
          width: '100%'
        }}>
                    Confirmar Preparación de Pedido
                  </button>
                </div>}

              {/* ACTION: LOAD TRUCK (Transportista) */}
              {user.rol === 'transportista' && selectedPedido.estado === 'preparado' && <div>
                  <h4 style={{
          marginBottom: '0.75rem'
        }}>Verificar Carga Física en Vehículo</h4>
                  <p style={{
          fontSize: '0.8rem',
          color: 'var(--text-light)',
          marginBottom: '1rem'
        }}>
                    Indica cuáles productos están disponibles. Si llevas menos de lo preparado o nada, la diferencia quedará pendiente para la sucursal y volverá al stock de fábrica.
                  </p>

                  <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          marginBottom: '1.5rem'
        }}>
                    {selectedPedido.items.map(it => {
            const isAvailable = (loadItems[it.producto_id] ?? it.cantidad_preparada) > 0;
            const loadedQty = loadItems[it.producto_id] ?? it.cantidad_preparada;
            const pendingQty = Math.max(0, it.cantidad_solicitada - loadedQty);
            return <div key={it.producto_id} className="glass-card" style={{
              padding: '1rem',
              borderRadius: '12px',
              background: isAvailable ? 'rgba(46, 213, 115, 0.05)' : 'rgba(255, 71, 87, 0.05)',
              border: isAvailable ? '1px solid rgba(46, 213, 115, 0.3)' : '1px solid rgba(255, 71, 87, 0.3)',
              transition: 'all 0.2s ease',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem'
            }}>
                          <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                            <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  cursor: 'pointer'
                }} onClick={() => {
                  setLoadItems(prev => ({
                    ...prev,
                    [it.producto_id]: isAvailable ? 0 : it.cantidad_preparada
                  }));
                }}>
                              <input type="checkbox" checked={isAvailable} readOnly style={{
                    width: '20px',
                    height: '20px',
                    accentColor: 'var(--success)',
                    cursor: 'pointer'
                  }} />
                              <div>
                                <strong style={{
                      fontSize: '0.95rem'
                    }}>{it.producto_nombre}</strong>
                                <div style={{
                      fontSize: '0.75rem',
                      color: 'var(--text-light)',
                      textTransform: 'capitalize'
                    }}>{formatTipo(it.tipo)}</div>
                              </div>
                            </div>
                            <div>
                              <span className={`badge ${isAvailable ? 'badge-activo' : 'badge-inactivo'}`} style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: '6px',
                    fontSize: '0.7rem'
                  }}>
                                {isAvailable ? '✓ Disponible' : '✗ Sin Stock'}
                              </span>
                            </div>
                          </div>

                          <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'rgba(255,255,255,0.03)',
                padding: '0.6rem 0.8rem',
                borderRadius: '8px'
              }}>
                            <div style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-light)'
                }}>
                              <div>Pedido Original: <strong>{formatQuantity(it.cantidad_solicitada, productos.find(p => p.id === it.producto_id)?.categoria === 'helados' ? { ...productos.find(p => p.id === it.producto_id), categoria: 'unidad', unidad_medida: 'unidad' } : productos.find(p => p.id === it.producto_id))}</strong></div>
                              <div style={{
                    marginTop: '2px'
                  }}>Preparado en Fábrica: <strong>{formatQuantity(it.cantidad_preparada, productos.find(p => p.id === it.producto_id)?.categoria === 'helados' ? { ...productos.find(p => p.id === it.producto_id), categoria: 'unidad', unidad_medida: 'unidad' } : productos.find(p => p.id === it.producto_id))}</strong></div>
                            </div>
                            <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  gap: '0.4rem'
                }}>
                              {isAvailable ? <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}>
                                  <span style={{
                      fontSize: '0.8rem',
                      color: 'var(--text-light)'
                    }}>Cargar:</span>
                                  <div style={{
                      width: '130px'
                    }}>
                                    <UnitCalculatorInput value={loadedQty} onChange={val => {
                        const clampedVal = Math.min(it.cantidad_preparada, val);
                        setLoadItems(prev => ({
                          ...prev,
                          [it.producto_id]: clampedVal
                        }));
                      }} product={productos.find(p => p.id === it.producto_id)?.categoria === 'helados' ? { ...productos.find(p => p.id === it.producto_id), categoria: 'unidad', unidad_medida: 'unidad' } : productos.find(p => p.id === it.producto_id)} placeholder="Cargar" min={1} />
                                  </div>
                                </div> : <div style={{
                    fontWeight: 600,
                    color: 'var(--danger)',
                    fontSize: '0.85rem'
                  }}>
                                  No se carga (0 u.)
                                </div>}
                              {pendingQty > 0 && <div style={{
                    fontSize: '0.75rem',
                    color: 'var(--warning)',
                    fontWeight: 600
                  }}>
                                  ⚠️ Quedarán {formatQuantity(pendingQty, product)} pendientes
                                </div>}
                            </div>
                          </div>
                        </div>;
          })}
                  </div>

                  <div style={{
          display: 'flex',
          gap: '0.75rem'
        }}>
                    <button className="btn btn-outline" onClick={() => setSelectedPedido(null)} style={{
            flex: 1
          }}>
                      ✕ Volver a Pedidos
                    </button>
                    <button className="btn btn-secondary" onClick={handleConfirmLoad} disabled={loading} style={{
            flex: 2
          }}>
                      Confirmar Carga y Salir de Viaje
                    </button>
                  </div>
                </div>}

            {/* ACTION: IN TRANSIT / DELIVER ACTIONS (Transportista) */}
            {user.rol === 'transportista' && selectedPedido.estado === 'en_transito' && <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.8rem'
      }}>
                <div className="suggestion-banner">
                  <div>
                    <strong>¿Tuviste algún inconveniente en el viaje?</strong><br />
                    Registra roturas o pérdidas antes de llegar.
                  </div>
                  <button className="btn btn-danger btn-sm" onClick={() => setShowLossModal(true)}>
                    ⚠️ Reportar Rotura/Merma
                  </button>
                </div>

                <button className="btn btn-primary" onClick={handleMarkDelivered} disabled={loading} style={{
          width: '100%'
        }}>
                  Entregar en Sucursal (Confirmar Descarga)
                </button>
              </div>}

            {/* ACTION: CONFIRM RECEIPT / CROSS-CONFIRMATION (Sucursal Employee / Transportista Depot) */}
            {(user.rol === 'sucursal' && (selectedPedido.estado === 'en_transito' || user.sucursal_id === 4 && selectedPedido.estado === 'preparado') || user.rol === 'transportista' && selectedPedido.sucursal_destino_id === user.sucursal_id && (selectedPedido.estado === 'en_transito' || selectedPedido.estado === 'preparado')) && <div style={{ marginTop: '1.2rem' }}>
                <h4 style={{
          marginBottom: '0.5rem'
        }}>
                  {user.sucursal_id === 4 ? 'Confirmación de Recepción Interna' : user.rol === 'transportista' ? 'Recepción de Mercadería en Depósito' : 'Control Cruzado de Recepción Física'}
                </h4>
                <p style={{
          fontSize: '0.8rem',
          color: 'var(--text-light)',
          marginBottom: '1.2rem'
        }}>
                  {user.sucursal_id === 4 ? 'Controla la mercadería retirada directamente de Fábrica. Escribe los pesos brutos en balanza (la tara se descuenta automáticamente) o las unidades recibidas.' : user.rol === 'transportista' ? 'Controla los insumos que ingresan a tu depósito. Ingresa las cantidades físicas recibidas.' : 'Controla la mercadería junto con el transportista. Para helados, carga el peso bruto de cada vasqueta/balde en balanza: el sistema descuenta la tara automáticamente.'}
                </p>

                <button className="btn btn-success" onClick={handleConfirmReceive} disabled={loading} style={{
          width: '100%'
        }}>
                  Confirmar Recepción y Actualizar mi Stock
                </button>
              </div>}
          </div>
        </div>;
};
export default OrderDetailModal;
