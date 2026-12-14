import { useEffect, useState } from 'react';
import { encontrarModulo } from '@services/api/configuracion';
import { esVistaMovil } from '@utils/offline/paquete';

// Menu de la vista movil (Configuracion > Vista movil). Los items se guardan como "menu:clave",
// por ejemplo "seguridad:/LlenadoContenedor" (las claves son las de configMenu.js).
export const MODULO_MENU_MOVIL = 'Menu_movil';

// Pantallas que pueden guardar sin internet (cola offline).
export const ITEMS_OFFLINE = [
  'seguridad:/LlenadoContenedor',
  'seguridad:/InspLleno',
  'seguridad:/Lector',
  'seguridad:/Transbordar',
];

// { movil: boolean, items: Set|null } — items null = sin configurar (se ve todo).
export function useMenuMovil() {
  const [movil, setMovil] = useState(false);
  const [items, setItems] = useState(null);

  useEffect(() => {
    const actualizar = () => setMovil(esVistaMovil());
    actualizar();
    window.addEventListener('resize', actualizar);
    encontrarModulo(MODULO_MENU_MOVIL)
      .then((res) => {
        const lista = JSON.parse(res?.[0]?.detalles || '{}')?.items;
        setItems(Array.isArray(lista) && lista.length ? new Set(lista) : null);
      })
      .catch(() => setItems(null));
    return () => window.removeEventListener('resize', actualizar);
  }, []);

  return { movil, items };
}

// Ruta actual -> clave del menu movil (para avisar si se abre una pantalla oculta en el movil).
export function claveDeRuta(pathname = '', query = {}) {
  const item = query?.item;
  if (!item) return null;
  const partes = pathname.split('/').filter(Boolean);
  const grupo = String(partes[0] || '').toLowerCase();
  const mapa = { seguridad: 'seguridad', transporte: 'transporte', costos: 'costos', almacen: 'almacen', informes: 'informes', maestros: 'maestros', formatos: 'formatos' };
  const menu = mapa[grupo];
  if (!menu) return null;
  return ['seguridad', 'transporte'].includes(menu) ? `${menu}:/${item}` : `${menu}:${item}`;
}
