import React from "react";
import { useRouter } from "next/router";

// Seccion "Formatos": aqui se agregan los formatos/informes a medida que se crean.
// Cada formato nuevo: una entrada en utils/configMenu.js (formatos) y su condicion aqui.
export default function Formatos() {
    const { query } = useRouter();
    const { item } = query;

    return (
        <div>
            {!item && null}
        </div>
    );
}
