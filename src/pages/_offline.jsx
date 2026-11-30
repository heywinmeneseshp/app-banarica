import React from 'react';
import Head from 'next/head';

// Se muestra (desde el service worker) cuando no hay internet y la pantalla pedida nunca se
// abrio con conexion en este equipo.
export default function SinConexion() {
  return (
    <>
      <Head><title>Sin conexion</title></Head>
      <div className="d-flex flex-column align-items-center justify-content-center text-center p-4" style={{ minHeight: '100vh' }}>
        <h4 className="mb-2">Sin conexion</h4>
        <p className="text-muted mb-3" style={{ maxWidth: 420 }}>
          Esta pantalla aun no se ha abierto con internet en este equipo, por eso no esta disponible sin conexion.
          Las pantallas que ya abriste antes si funcionan.
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { window.location.href = "/"; }}>Ir al inicio</button>
      </div>
    </>
  );
}
