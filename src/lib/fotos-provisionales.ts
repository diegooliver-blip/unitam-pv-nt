/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/fotos-provisionales.ts.
 * FOTOS PROVISIONALES (Diego, 2026-12-28): la imagen que se enseña mientras no llega la foto real
 * del modelo. NUNCA pasa por foto real: cada entrada dice de dónde sale (`procedencia`) y la
 * pantalla pinta «Foto de referencia» (`esFotoProvisional`).
 *   · modelo-hermano:<sku>     foto real de otro color del mismo modelo padre (mismo corte)
 *   · erp-referencia           el dibujo del tipo de prenda que enseña el NT (GruposSolicitud)
 *   · modelo-mismo-tipo:<sku>  foto real de otro modelo del mismo tipo de prenda del ERP
 * `de` es el modelo cuya foto (y cuyas medidas de foto) se usan; null en los dibujos del ERP.
 * {"sinFotoReal":191,"modeloHermano":31,"erpReferencia":151,"modeloMismoTipo":0,"sinNada":9,"dibujosDelErp":97}
 * Sin nada (siguen en «Foto pendiente»): ZAFIR00CRUN7U (sin tipo de prenda en el ERP), ZANR1NOCRUU3U (sin tipo de prenda en el ERP), ZANAVYOCRUU4U (sin tipo de prenda en el ERP), ZAEPSILCRUM4U (sin tipo de prenda en el ERP), ZA238B0CRU48U (sin tipo de prenda en el ERP), ZA00114EVA01U (sin tipo de prenda en el ERP), ZA00080EVA01U (sin tipo de prenda en el ERP), GOCSFL0A2815U (tipo 106 sin dibujo de frente ni foto), PAHS000D0602D (tipo 64 sin dibujo de frente ni foto)
 */
import type { FotoModelo } from "./fotos";

export type FotoProvisional = {
  de: string | null;
  procedencia: string;
  tipoErp?: string;
  foto: FotoModelo;
};

export const FOTOS_PROVISIONALES: Readonly<Record<string, FotoProvisional>> = {
  BECSBL0A1910C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_BERMUDA · Bermuda (Id_TipoPrenda 65)",
    foto: {
      principal: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp",
      mini: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp"],
        ["Espalda", "/prendas/referencia/PT_BERMUDA-vista_espalda_bermuda.webp"],
      ],
      origen: "provisional",
    },
  },
  BECSBL0A1930C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_BERMUDA · Bermuda (Id_TipoPrenda 65)",
    foto: {
      principal: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp",
      mini: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp"],
        ["Espalda", "/prendas/referencia/PT_BERMUDA-vista_espalda_bermuda.webp"],
      ],
      origen: "provisional",
    },
  },
  BECS000A1930C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_BERMUDA · Bermuda (Id_TipoPrenda 65)",
    foto: {
      principal: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp",
      mini: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp"],
        ["Espalda", "/prendas/referencia/PT_BERMUDA-vista_espalda_bermuda.webp"],
      ],
      origen: "provisional",
    },
  },
  BECSD00A1930D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_BERMUDA · Bermuda (Id_TipoPrenda 65)",
    foto: {
      principal: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp",
      mini: "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_BERMUDA-vista_frente_bermuda.webp"],
        ["Espalda", "/prendas/referencia/PT_BERMUDA-vista_espalda_bermuda.webp"],
      ],
      origen: "provisional",
    },
  },
  BLCSML0B5511D: {
    de: "BLCSML0B5501D",
    procedencia: "modelo-hermano:BLCSML0B5501D",
    foto: {
      principal: "/prendas/BLCSML0B5501D-frente.webp",
      mini: "/prendas/BLCSML0B5501D-mini.webp",
      vistas: [
        ["Frente", "/prendas/BLCSML0B5501D-frente.webp"],
        ["Espalda", "/prendas/BLCSML0B5501D-espalda.webp"],
        ["Lateral derecho", "/prendas/BLCSML0B5501D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/BLCSML0B5501D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  BLEJSMLE62V9D: {
    de: "BLEJSMLE6292D",
    procedencia: "modelo-hermano:BLEJSMLE6292D",
    foto: {
      principal: "/prendas/BLEJSMLE6292D-frente.webp",
      mini: "/prendas/BLEJSMLE6292D-mini.webp",
      vistas: [
        ["Frente", "/prendas/BLEJSMLE6292D-frente.webp"],
        ["Espalda", "/prendas/BLEJSMLE6292D-espalda.webp"],
        ["Lateral derecho", "/prendas/BLEJSMLE6292D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/BLEJSMLE6292D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  BLCSMCID0302D: {
    de: "BLCSMCID0310D",
    procedencia: "modelo-hermano:BLCSMCID0310D",
    foto: {
      principal: "/prendas/BLCSMCID0310D-frente.webp",
      mini: "/prendas/BLCSMCID0310D-mini.webp",
      vistas: [
        ["Frente", "/prendas/BLCSMCID0310D-frente.webp"],
        ["Espalda", "/prendas/BLCSMCID0310D-espalda.webp"],
        ["Lateral derecho", "/prendas/BLCSMCID0310D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/BLCSMCID0310D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  BLCSMLID0310D: {
    de: "BLCSMLID0301D",
    procedencia: "modelo-hermano:BLCSMLID0301D",
    foto: {
      principal: "/prendas/BLCSMLID0301D-frente.webp",
      mini: "/prendas/BLCSMLID0301D-mini.webp",
      vistas: [
        ["Frente", "/prendas/BLCSMLID0301D-frente.webp"],
        ["Espalda", "/prendas/BLCSMLID0301D-espalda.webp"],
        ["Lateral derecho", "/prendas/BLCSMLID0301D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/BLCSMLID0301D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  BLCSMLID0302D: {
    de: "BLCSMLID0301D",
    procedencia: "modelo-hermano:BLCSMLID0301D",
    foto: {
      principal: "/prendas/BLCSMLID0301D-frente.webp",
      mini: "/prendas/BLCSMLID0301D-mini.webp",
      vistas: [
        ["Frente", "/prendas/BLCSMLID0301D-frente.webp"],
        ["Espalda", "/prendas/BLCSMLID0301D-espalda.webp"],
        ["Lateral derecho", "/prendas/BLCSMLID0301D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/BLCSMLID0301D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSML0B5545C: {
    de: "CACSML0B5501C",
    procedencia: "modelo-hermano:CACSML0B5501C",
    foto: {
      principal: "/prendas/CACSML0B5501C-frente.webp",
      mini: "/prendas/CACSML0B5501C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSML0B5501C-frente.webp"],
        ["Espalda", "/prendas/CACSML0B5501C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSML0B5501C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSML0B5501C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISML0B5340C: {
    de: "CAISML0B5310C",
    procedencia: "modelo-hermano:CAISML0B5310C",
    foto: {
      principal: "/prendas/CAISML0B5310C-frente.webp",
      mini: "/prendas/CAISML0B5310C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CAISML0B5310C-frente.webp"],
        ["Espalda", "/prendas/CAISML0B5310C-espalda.webp"],
        ["Lateral derecho", "/prendas/CAISML0B5310C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CAISML0B5310C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISML0B5311C: {
    de: "CAISML0B5310C",
    procedencia: "modelo-hermano:CAISML0B5310C",
    foto: {
      principal: "/prendas/CAISML0B5310C-frente.webp",
      mini: "/prendas/CAISML0B5310C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CAISML0B5310C-frente.webp"],
        ["Espalda", "/prendas/CAISML0B5310C-espalda.webp"],
        ["Lateral derecho", "/prendas/CAISML0B5310C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CAISML0B5310C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISML0A2030C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CAMISA · Industrial (Id_TipoPrenda 16)",
    foto: {
      principal: "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp",
      mini: "/prendas/referencia/PT_CAMISA-vista_frente_camisa-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp"],
        ["Espalda", "/prendas/referencia/PT_CAMISA-vista_espalda_camisa.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISMLSB5504C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CAMISA · Vigilancia (Id_TipoPrenda 18)",
    foto: {
      principal: "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp",
      mini: "/prendas/referencia/PT_CAMISA-vista_frente_camisa-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp"],
        ["Espalda", "/prendas/referencia/PT_CAMISA-vista_espalda_camisa.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISMLSB55L1C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CAMISA · Vigilancia (Id_TipoPrenda 18)",
    foto: {
      principal: "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp",
      mini: "/prendas/referencia/PT_CAMISA-vista_frente_camisa-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp"],
        ["Espalda", "/prendas/referencia/PT_CAMISA-vista_espalda_camisa.webp"],
      ],
      origen: "provisional",
    },
  },
  CAISMLSB5508C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CAMISA · Vigilancia (Id_TipoPrenda 18)",
    foto: {
      principal: "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp",
      mini: "/prendas/referencia/PT_CAMISA-vista_frente_camisa-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp"],
        ["Espalda", "/prendas/referencia/PT_CAMISA-vista_espalda_camisa.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSKR0D0302C: {
    de: "CACSKR0D0316C",
    procedencia: "modelo-hermano:CACSKR0D0316C",
    foto: {
      principal: "/prendas/CACSKR0D0316C-frente.webp",
      mini: "/prendas/CACSKR0D0316C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSKR0D0316C-frente.webp"],
        ["Espalda", "/prendas/CACSKR0D0316C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSKR0D0316C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSKR0D0316C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CAVSML0E0402C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CAMISA · Ejecutiva (Id_TipoPrenda 14)",
    foto: {
      principal: "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp",
      mini: "/prendas/referencia/PT_CAMISA-vista_frente_camisa-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CAMISA-vista_frente_camisa.webp"],
        ["Espalda", "/prendas/referencia/PT_CAMISA-vista_espalda_camisa.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSMCID0310C: {
    de: "CACSMCID0301C",
    procedencia: "modelo-hermano:CACSMCID0301C",
    foto: {
      principal: "/prendas/CACSMCID0301C-frente.webp",
      mini: "/prendas/CACSMCID0301C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSMCID0301C-frente.webp"],
        ["Espalda", "/prendas/CACSMCID0301C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSMCID0301C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSMCID0301C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSMCID0302C: {
    de: "CACSMCID0301C",
    procedencia: "modelo-hermano:CACSMCID0301C",
    foto: {
      principal: "/prendas/CACSMCID0301C-frente.webp",
      mini: "/prendas/CACSMCID0301C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSMCID0301C-frente.webp"],
        ["Espalda", "/prendas/CACSMCID0301C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSMCID0301C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSMCID0301C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSMCID03T8C: {
    de: "CACSMCID0301C",
    procedencia: "modelo-hermano:CACSMCID0301C",
    foto: {
      principal: "/prendas/CACSMCID0301C-frente.webp",
      mini: "/prendas/CACSMCID0301C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSMCID0301C-frente.webp"],
        ["Espalda", "/prendas/CACSMCID0301C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSMCID0301C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSMCID0301C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSMLID0302C: {
    de: "CACSMLID0301C",
    procedencia: "modelo-hermano:CACSMLID0301C",
    foto: {
      principal: "/prendas/CACSMLID0301C-frente.webp",
      mini: "/prendas/CACSMLID0301C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSMLID0301C-frente.webp"],
        ["Espalda", "/prendas/CACSMLID0301C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSMLID0301C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSMLID0301C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CACSMLID03T8C: {
    de: "CACSMLID0301C",
    procedencia: "modelo-hermano:CACSMLID0301C",
    foto: {
      principal: "/prendas/CACSMLID0301C-frente.webp",
      mini: "/prendas/CACSMLID0301C-mini.webp",
      vistas: [
        ["Frente", "/prendas/CACSMLID0301C-frente.webp"],
        ["Espalda", "/prendas/CACSMLID0301C-espalda.webp"],
        ["Lateral derecho", "/prendas/CACSMLID0301C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/CACSMLID0301C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  CHCSVESG0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chaleco Plastificado (Id_TipoPrenda 23)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_plastificado.webp"],
      ],
      origen: "provisional",
    },
  },
  CHCSDP0G0310D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chaleco Plastificado Dama (Id_TipoPrenda 80)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_plastificado.webp"],
      ],
      origen: "provisional",
    },
  },
  CHISPK2G0210U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chaleco Plastificado (Id_TipoPrenda 23)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_plastificado.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_plastificado.webp"],
      ],
      origen: "provisional",
    },
  },
  CLISRG0J6410U: {
    de: "CLISRG0J6411U",
    procedencia: "modelo-hermano:CLISRG0J6411U",
    foto: {
      principal: "/prendas/CLISRG0J6411U-frente.webp",
      mini: "/prendas/CLISRG0J6411U-mini.webp",
      vistas: [
        ["Frente", "/prendas/CLISRG0J6411U-frente.webp"],
        ["Espalda", "/prendas/CLISRG0J6411U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  CLISRG0J6436U: {
    de: "CLISRG0J6411U",
    procedencia: "modelo-hermano:CLISRG0J6411U",
    foto: {
      principal: "/prendas/CLISRG0J6411U-frente.webp",
      mini: "/prendas/CLISRG0J6411U-mini.webp",
      vistas: [
        ["Frente", "/prendas/CLISRG0J6411U-frente.webp"],
        ["Espalda", "/prendas/CLISRG0J6411U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  CLISRG0J6443U: {
    de: "CLISRG0J6411U",
    procedencia: "modelo-hermano:CLISRG0J6411U",
    foto: {
      principal: "/prendas/CLISRG0J6411U-frente.webp",
      mini: "/prendas/CLISRG0J6411U-mini.webp",
      vistas: [
        ["Frente", "/prendas/CLISRG0J6411U-frente.webp"],
        ["Espalda", "/prendas/CLISRG0J6411U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  CLISRG0J64R4U: {
    de: "CLISRG0J6411U",
    procedencia: "modelo-hermano:CLISRG0J6411U",
    foto: {
      principal: "/prendas/CLISRG0J6411U-frente.webp",
      mini: "/prendas/CLISRG0J6411U-mini.webp",
      vistas: [
        ["Frente", "/prendas/CLISRG0J6411U-frente.webp"],
        ["Espalda", "/prendas/CLISRG0J6411U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  CHIS209D0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Capitoneada con Gorro (Id_TipoPrenda 38)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_capitoneada_gorro.webp"],
      ],
      origen: "provisional",
    },
  },
  CHIS209D0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Capitoneada con Gorro (Id_TipoPrenda 38)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_capitoneada_gorro.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_capitoneada_gorro.webp"],
      ],
      origen: "provisional",
    },
  },
  CHCSJAKG0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Plastificado (Id_TipoPrenda 25)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_plastic.webp"],
      ],
      origen: "provisional",
    },
  },
  CHCSJAKG0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Plastificado (Id_TipoPrenda 25)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_plastic.webp"],
      ],
      origen: "provisional",
    },
  },
  CHISDK5D03S7U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Alta Visibilidad (Id_TipoPrenda 96)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_alta_visibilidad.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_alta_visibilidad-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_alta_visibilidad.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_alta_visibilidad.webp"],
      ],
      origen: "provisional",
    },
  },
  CHIS000A4034U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Mezclilla (Id_TipoPrenda 32)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_mezclilla.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_mezclilla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_mezclilla.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_mezclilla.webp"],
      ],
      origen: "provisional",
    },
  },
  CHIS214G03S9U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Plastificado con Cinta (Id_TipoPrenda 26)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_plastic_cinta.webp"],
      ],
      origen: "provisional",
    },
  },
  CHIS214G03M4U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Chamarra Plastificado con Cinta (Id_TipoPrenda 26)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_plastic_cinta.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_plastic_cinta.webp"],
      ],
      origen: "provisional",
    },
  },
  CHISDM1S6201U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Rain Shield (Id_TipoPrenda 104)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_rain_shield.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_rain_shield-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_chamarra_rain_shield.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_chamarra_rain_shield.webp"],
      ],
      origen: "provisional",
    },
  },
  CHISNP0G0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Rompevientos con Gorro (Id_TipoPrenda 105)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_rompevientos_gorro.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_rompevientos_gorro-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_rompevientos_gorro.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_rompevientos_gorro.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSAIRB5501U: {
    de: "FICSAIRB55M2U",
    procedencia: "modelo-hermano:FICSAIRB55M2U",
    foto: {
      principal: "/prendas/FICSAIRB55M2U-frente.webp",
      mini: "/prendas/FICSAIRB55M2U-mini.webp",
      vistas: [
        ["Frente", "/prendas/FICSAIRB55M2U-frente.webp"],
        ["Espalda", "/prendas/FICSAIRB55M2U-espalda.webp"],
        ["Lateral derecho", "/prendas/FICSAIRB55M2U-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/FICSAIRB55M2U-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSDB0B5502D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Basica Dama (Id_TipoPrenda 78)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_basica_dama.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_basica_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_basica_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_basica_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSTP0B5510U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Mahi (Id_TipoPrenda 75)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_mahi.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSTP0B5502U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Mahi (Id_TipoPrenda 75)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_mahi.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSTP0B55L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Mahi (Id_TipoPrenda 75)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_mahi.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_mahi.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSCP0B5502C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Paris Caballero (Id_TipoPrenda 101)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_paris_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSCP0B5501C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Paris Caballero (Id_TipoPrenda 101)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_paris_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSPD0B5502D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Paris Dama (Id_TipoPrenda 77)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_paris.webp"],
      ],
      origen: "provisional",
    },
  },
  FICSPD0B5501D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Filipina Paris Dama (Id_TipoPrenda 77)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_filipina_paris.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_filipina_paris.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS322D0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo (Id_TipoPrenda 29)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS322D0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo (Id_TipoPrenda 29)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSFDXD03L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo (Id_TipoPrenda 29)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSFDXD0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo (Id_TipoPrenda 29)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSPTD0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sport (Id_TipoPrenda 116)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sport.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sport-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sport.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sport.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSPTD0302U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sport (Id_TipoPrenda 116)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sport.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sport-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sport.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sport.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSPTD0301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sport (Id_TipoPrenda 116)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sport.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sport-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sport.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sport.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS528D03M9U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Foamy con Malla (Id_TipoPrenda 27)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_foamy_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS528D03N4U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Foamy con Malla (Id_TipoPrenda 27)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_foamy_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_foamy_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSPESD0310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Pescador (Id_TipoPrenda 30)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_pescador.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_pescador-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_pescador.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_pescador.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSPESD0330U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Pescador (Id_TipoPrenda 30)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_pescador.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_pescador-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_pescador.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_pescador.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSTP0A2810U: {
    de: "GOCSTP0A2801U",
    procedencia: "modelo-hermano:GOCSTP0A2801U",
    foto: {
      principal: "/prendas/GOCSTP0A2801U-frente.webp",
      mini: "/prendas/GOCSTP0A2801U-mini.webp",
      vistas: [
        ["Frente", "/prendas/GOCSTP0A2801U-frente.webp"],
        ["Espalda", "/prendas/GOCSTP0A2801U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSTP0A2830U: {
    de: "GOCSTP0A2801U",
    procedencia: "modelo-hermano:GOCSTP0A2801U",
    foto: {
      principal: "/prendas/GOCSTP0A2801U-frente.webp",
      mini: "/prendas/GOCSTP0A2801U-mini.webp",
      vistas: [
        ["Frente", "/prendas/GOCSTP0A2801U-frente.webp"],
        ["Espalda", "/prendas/GOCSTP0A2801U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSTP0A2845U: {
    de: "GOCSTP0A2801U",
    procedencia: "modelo-hermano:GOCSTP0A2801U",
    foto: {
      principal: "/prendas/GOCSTP0A2801U-frente.webp",
      mini: "/prendas/GOCSTP0A2801U-mini.webp",
      vistas: [
        ["Frente", "/prendas/GOCSTP0A2801U-frente.webp"],
        ["Espalda", "/prendas/GOCSTP0A2801U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS638J63T3U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo con Malla (Id_TipoPrenda 28)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS638J63M5U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo con Malla (Id_TipoPrenda 28)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS638J63M6U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo con Malla (Id_TipoPrenda 28)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCS638J63T2U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Polo con Malla (Id_TipoPrenda 28)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_polo_malla-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_polo_malla.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_polo_malla.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSTP0A2846U: {
    de: "GOCSTP0A2801U",
    procedencia: "modelo-hermano:GOCSTP0A2801U",
    foto: {
      principal: "/prendas/GOCSTP0A2801U-frente.webp",
      mini: "/prendas/GOCSTP0A2801U-mini.webp",
      vistas: [
        ["Frente", "/prendas/GOCSTP0A2801U-frente.webp"],
        ["Espalda", "/prendas/GOCSTP0A2801U-espalda.webp"],
      ],
      origen: "provisional",
    },
  },
  GCCSMOCB55M4U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Gorro Chef Oriental (Id_TipoPrenda 71)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_gorro_oriental.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_gorro_oriental.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_gorro_oriental.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  GCCSOM0E0802U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Gorro Chef Oriental (Id_TipoPrenda 71)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_gorro_oriental.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_gorro_oriental.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_gorro_oriental.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  GCCSOM0E0801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Gorro Chef Oriental (Id_TipoPrenda 71)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_gorro_oriental.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_gorro_oriental.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_gorro_oriental.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  GCCSTO0J5201U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Gorro Chef Oriental (Id_TipoPrenda 71)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_gorro_oriental.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_gorro_oriental.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_gorro_oriental.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_gorro_oriental.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  JCCSVAPE06P5D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Bata Camarista (Id_TipoPrenda 12)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_bata_camarista.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_bata_camarista-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_bata_camarista.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_bata_camarista.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBLCB5510C: {
    de: "JQHSBLCB5501C",
    procedencia: "modelo-hermano:JQHSBLCB5501C",
    foto: {
      principal: "/prendas/JQHSBLCB5501C-frente.webp",
      mini: "/prendas/JQHSBLCB5501C-mini.webp",
      vistas: [
        ["Frente", "/prendas/JQHSBLCB5501C-frente.webp"],
        ["Espalda", "/prendas/JQHSBLCB5501C-espalda.webp"],
        ["Lateral derecho", "/prendas/JQHSBLCB5501C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/JQHSBLCB5501C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBLCB5511C: {
    de: "JQHSBLCB5501C",
    procedencia: "modelo-hermano:JQHSBLCB5501C",
    foto: {
      principal: "/prendas/JQHSBLCB5501C-frente.webp",
      mini: "/prendas/JQHSBLCB5501C-mini.webp",
      vistas: [
        ["Frente", "/prendas/JQHSBLCB5501C-frente.webp"],
        ["Espalda", "/prendas/JQHSBLCB5501C-espalda.webp"],
        ["Lateral derecho", "/prendas/JQHSBLCB5501C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/JQHSBLCB5501C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBLCB5502C: {
    de: "JQHSBLCB5501C",
    procedencia: "modelo-hermano:JQHSBLCB5501C",
    foto: {
      principal: "/prendas/JQHSBLCB5501C-frente.webp",
      mini: "/prendas/JQHSBLCB5501C-mini.webp",
      vistas: [
        ["Frente", "/prendas/JQHSBLCB5501C-frente.webp"],
        ["Espalda", "/prendas/JQHSBLCB5501C-espalda.webp"],
        ["Lateral derecho", "/prendas/JQHSBLCB5501C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/JQHSBLCB5501C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBSDB5510D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Basico Dama (Id_TipoPrenda 86)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirurgico_basic_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBSDB5511D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Basico Dama (Id_TipoPrenda 86)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirurgico_basic_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBSDB5502D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Basico Dama (Id_TipoPrenda 86)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirurgico_basic_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBSDB5501D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Basico Dama (Id_TipoPrenda 86)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirurgico_basic_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBSDB5546D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Basico Dama (Id_TipoPrenda 86)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirurgico_basic_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirurgico_basic_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBCOB55K1D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Cosmo (Id_TipoPrenda 11)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirur_cosmo.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBCOB55L8D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Cosmo (Id_TipoPrenda 11)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirur_cosmo.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSBCOB55J9D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Cosmo (Id_TipoPrenda 11)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_quirur_cosmo.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_quirur_cosmo.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCFWS6311C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCFWS6302C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCFWS6301C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCFWS6346C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDFWS6310D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDFWS6311D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDFWS6302D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDFWS6301D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCJFS6301C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCJFS6327C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Cab (Id_TipoPrenda 107)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDJFS6318D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDJFS6301D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDJFS6327D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico FOUR-WAY Dama (Id_TipoPrenda 108)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_fourway_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_fourway_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCPAS6510C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Performance Cab (Id_TipoPrenda 115)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_performance_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSCPAS65L8C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Performance Cab (Id_TipoPrenda 115)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_performance_cab.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_performance_cab.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDPAS6510D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Performance Dama (Id_TipoPrenda 114)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_performance_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  JQHSDPAS65L8D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_HOSPITA · Quirurgico Performance Dama (Id_TipoPrenda 114)",
    foto: {
      principal: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama.webp",
      mini: "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_HOSPITA-vista_frente_performance_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_HOSPITA-vista_espalda_performance_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  MACSCV0E0801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Cuello V (Id_TipoPrenda 45)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cuello_v.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cuello_v-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cuello_v.webp"]],
      origen: "provisional",
    },
  },
  MACS000B1701U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Cocinero (Id_TipoPrenda 48)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero.webp"]],
      origen: "provisional",
    },
  },
  MACS000A2002U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Cocinero (Id_TipoPrenda 48)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_cocinero.webp"]],
      origen: "provisional",
    },
  },
  MACSPM0E0801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Pechera (Id_TipoPrenda 49)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_pechera.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_pechera-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_pechera.webp"]],
      origen: "provisional",
    },
  },
  MACSCH0E11R3U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Chicago (Id_TipoPrenda 42)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp"]],
      origen: "provisional",
    },
  },
  MACSCH0E11R2U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Chicago (Id_TipoPrenda 42)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp"]],
      origen: "provisional",
    },
  },
  MACSCH0E11S3U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Chicago (Id_TipoPrenda 42)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp"]],
      origen: "provisional",
    },
  },
  MACSCH0E1146U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Chicago (Id_TipoPrenda 42)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_chicago.webp"]],
      origen: "provisional",
    },
  },
  MACSCOMB1776U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Combinado (Id_TipoPrenda 43)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado.webp"]],
      origen: "provisional",
    },
  },
  MACSCOMB17O5U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Combinado (Id_TipoPrenda 43)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_combinado.webp"]],
      origen: "provisional",
    },
  },
  MACSAJ0E1310U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Regio (Id_TipoPrenda 112)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp"]],
      origen: "provisional",
    },
  },
  MACSAJ0E1348U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Regio (Id_TipoPrenda 112)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp"]],
      origen: "provisional",
    },
  },
  MACSAJ0E1301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Regio (Id_TipoPrenda 112)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_regio.webp"]],
      origen: "provisional",
    },
  },
  MACSBAJE13L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Texano (Id_TipoPrenda 113)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp"]],
      origen: "provisional",
    },
  },
  MACSBAJE13U1U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Texano (Id_TipoPrenda 113)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp"]],
      origen: "provisional",
    },
  },
  MACSBAJE1301U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Texano (Id_TipoPrenda 113)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_texano.webp"]],
      origen: "provisional",
    },
  },
  MACSTM0B05N9U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Tipo Mesero (Id_TipoPrenda 90)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_mesero.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_mesero-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_mesero.webp"]],
      origen: "provisional",
    },
  },
  MMCSR00E0801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Mandil Reversible (Id_TipoPrenda 50)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_reversible.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_reversible-mini.webp",
      vistas: [["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_mandil_reversible.webp"]],
      origen: "provisional",
    },
  },
  OVISCMLB17R4C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_OVEROL · Overol (Id_TipoPrenda 9)",
    foto: {
      principal: "/prendas/referencia/PT_OVEROL-vista_frente_overol.webp",
      mini: "/prendas/referencia/PT_OVEROL-vista_frente_overol-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_OVEROL-vista_frente_overol.webp"],
        ["Espalda", "/prendas/referencia/PT_OVEROL-vista_espalda_overol.webp"],
      ],
      origen: "provisional",
    },
  },
  OVISMLCA6843C: {
    de: "OVISMLCA6810C",
    procedencia: "modelo-hermano:OVISMLCA6810C",
    foto: {
      principal: "/prendas/OVISMLCA6810C-frente.webp",
      mini: "/prendas/OVISMLCA6810C-mini.webp",
      vistas: [
        ["Frente", "/prendas/OVISMLCA6810C-frente.webp"],
        ["Espalda", "/prendas/OVISMLCA6810C-espalda.webp"],
        ["Lateral derecho", "/prendas/OVISMLCA6810C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/OVISMLCA6810C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  OVISSNPA3810C: {
    de: "OVISSNPA3843C",
    procedencia: "modelo-hermano:OVISSNPA3843C",
    foto: {
      principal: "/prendas/OVISSNPA3843C-frente.webp",
      mini: "/prendas/OVISSNPA3843C-mini.webp",
      vistas: [
        ["Frente", "/prendas/OVISSNPA3843C-frente.webp"],
        ["Espalda", "/prendas/OVISSNPA3843C-espalda.webp"],
        ["Lateral derecho", "/prendas/OVISSNPA3843C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/OVISSNPA3843C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A1930D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISDIMI6510D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISDIMI6530D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSSP0B5301C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSSPII6510C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSSPII6530C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCREU0110D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Stretch Dama (Id_TipoPrenda 55)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_stretch_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCREU0130D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Stretch Dama (Id_TipoPrenda 55)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_stretch_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCREU0101D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Stretch Dama (Id_TipoPrenda 55)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_stretch_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_stretch_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCP0A1930C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCR0L2801C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSRY0B05N9C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PACS000L0408C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSDRBB05O2C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSRDCB05N8C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PACS0RYB05O3C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Chef (Id_TipoPrenda 68)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_chef.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_chef.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSPCB0610C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSPCB0642C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSPCB0601C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Caballero (Id_TipoPrenda 61)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0B5310C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0B1710C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0B1740C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0B5340C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0B5410C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0B5330C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0B5311C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3021C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0B5301C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A2002C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0A2010C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISBL0A2030C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Bolsa Lateral (Id_TipoPrenda 52)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_bolsa_lateral.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_bolsa_lateral.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_PANTALN-vista_lado_der_bolsa_lateral.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_PANTALN-vista_lado_izq_bolsa_lateral.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A2030C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3810C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3811C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3840C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3843C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Industrial Caballero (Id_TipoPrenda 62)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind_caballero.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_caballero.webp"],
      ],
      origen: "provisional",
    },
  },
  PACSCR0U0233D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Mezclilla Stretch Dama (Id_TipoPrenda 56)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_stretch_dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_stretch_dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_stretch_dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_mezclilla_stretch_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A2333C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Mezclilla Caballero (Id_TipoPrenda 58)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_PANTALN-vista_lado_der_mezclilla_caballero.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_PANTALN-vista_lado_izq_mezclilla_caballero.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A3533C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Mezclilla Caballero (Id_TipoPrenda 58)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_PANTALN-vista_lado_der_mezclilla_caballero.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_PANTALN-vista_lado_izq_mezclilla_caballero.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  PAISCR0A2314C: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Mezclilla Caballero (Id_TipoPrenda 58)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_mezclilla_caballero.webp"],
        [
          "Lateral derecho",
          "/prendas/referencia/PT_PANTALN-vista_lado_der_mezclilla_caballero.webp",
        ],
        [
          "Lateral izquierdo",
          "/prendas/referencia/PT_PANTALN-vista_lado_izq_mezclilla_caballero.webp",
        ],
      ],
      origen: "provisional",
    },
  },
  PACSCM0D0310D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Pantalon Camarista (Id_TipoPrenda 67)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_camarista.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_pant_camarista-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_pant_camarista.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_pant_camarista.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSP0B0610D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSP0B0642D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PAVSSP0B0601D: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PANTALN · Casual Dama (Id_TipoPrenda 59)",
    foto: {
      principal: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp",
      mini: "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PANTALN-vista_frente_casual_ind__dama.webp"],
        ["Espalda", "/prendas/referencia/PT_PANTALN-vista_espalda_casual_ind_dama.webp"],
      ],
      origen: "provisional",
    },
  },
  PLCSML0D1010U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_PLAYERA · Cuello Redondo Manga Larga (Id_TipoPrenda 97)",
    foto: {
      principal: "/prendas/referencia/PT_PLAYERA-vista_frente_cuello_redondo_ml.webp",
      mini: "/prendas/referencia/PT_PLAYERA-vista_frente_cuello_redondo_ml-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_PLAYERA-vista_frente_cuello_redondo_ml.webp"],
        ["Espalda", "/prendas/referencia/PT_PLAYERA-vista_espalda_cuello_redondo_ml.webp"],
      ],
      origen: "provisional",
    },
  },
  PLCSDPPJ6202D: {
    de: "PLCSDPPJ6201D",
    procedencia: "modelo-hermano:PLCSDPPJ6201D",
    foto: {
      principal: "/prendas/PLCSDPPJ6201D-frente.webp",
      mini: "/prendas/PLCSDPPJ6201D-mini.webp",
      vistas: [["Frente", "/prendas/PLCSDPPJ6201D-frente.webp"]],
      origen: "provisional",
    },
  },
  PLCSCCHD10K2C: {
    de: "PLCSCCHD1001C",
    procedencia: "modelo-hermano:PLCSCCHD1001C",
    foto: {
      principal: "/prendas/PLCSCCHD1001C-frente.webp",
      mini: "/prendas/PLCSCCHD1001C-mini.webp",
      vistas: [
        ["Frente", "/prendas/PLCSCCHD1001C-frente.webp"],
        ["Espalda", "/prendas/PLCSCCHD1001C-espalda.webp"],
        ["Lateral derecho", "/prendas/PLCSCCHD1001C-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/PLCSCCHD1001C-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  PLCSDCHD10K2D: {
    de: "PLCSDCHD1001D",
    procedencia: "modelo-hermano:PLCSDCHD1001D",
    foto: {
      principal: "/prendas/PLCSDCHD1001D-frente.webp",
      mini: "/prendas/PLCSDCHD1001D-mini.webp",
      vistas: [
        ["Frente", "/prendas/PLCSDCHD1001D-frente.webp"],
        ["Espalda", "/prendas/PLCSDCHD1001D-espalda.webp"],
        ["Lateral derecho", "/prendas/PLCSDCHD1001D-lado-der.webp"],
        ["Lateral izquierdo", "/prendas/PLCSDCHD1001D-lado-izq.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSTSA2810U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sombrero Tipo Safari (Id_TipoPrenda 100)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sombrero_safari.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSTSA28U1U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sombrero Tipo Safari (Id_TipoPrenda 100)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sombrero_safari.webp"],
      ],
      origen: "provisional",
    },
  },
  GOCSSTSA2827U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_GORRA · Sombrero Tipo Safari (Id_TipoPrenda 100)",
    foto: {
      principal: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp",
      mini: "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_GORRA-vista_frente_sombrero_safari.webp"],
        ["Espalda", "/prendas/referencia/PT_GORRA-vista_espalda_sombrero_safari.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSCC0J4810U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSCC0J48L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSCC0J4801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSSCCJ4810U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSSCCJ48L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  SUCSSCCJ4801U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_CHAMARR · Sudadera (Id_TipoPrenda 35)",
    foto: {
      principal: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp",
      mini: "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_CHAMARR-vista_frente_sudadera.webp"],
        ["Espalda", "/prendas/referencia/PT_CHAMARR-vista_espalda_sudadera.webp"],
      ],
      origen: "provisional",
    },
  },
  GCCSTCOJ5202U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Turbante (Id_TipoPrenda 69)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_turbante.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_turbante.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_turbante.webp"],
      ],
      origen: "provisional",
    },
  },
  GCCSTCOB55L8U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Turbante (Id_TipoPrenda 69)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_turbante.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_turbante.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_turbante.webp"],
      ],
      origen: "provisional",
    },
  },
  GCCSTCOJ5201U: {
    de: null,
    procedencia: "erp-referencia",
    tipoErp: "PT_RESTAUR · Turbante (Id_TipoPrenda 69)",
    foto: {
      principal: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp",
      mini: "/prendas/referencia/PT_RESTAUR-vista_frente_turbante-mini.webp",
      vistas: [
        ["Frente", "/prendas/referencia/PT_RESTAUR-vista_frente_turbante.webp"],
        ["Espalda", "/prendas/referencia/PT_RESTAUR-vista_espalda_turbante.webp"],
        ["Lateral derecho", "/prendas/referencia/PT_RESTAUR-vista_lado_derecho_turbante.webp"],
        ["Lateral izquierdo", "/prendas/referencia/PT_RESTAUR-vista_lado_izquierdo_turbante.webp"],
      ],
      origen: "provisional",
    },
  },
};

export const RESUMEN_PROVISIONALES = {
  sinFotoReal: 191,
  modeloHermano: 31,
  erpReferencia: 151,
  modeloMismoTipo: 0,
  sinNada: 9,
  dibujosDelErp: 97,
} as const;
