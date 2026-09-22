# Graph Report - UNITAM PRUEBA 2 PV-NT  (2026-09-22)

## Corpus Check
- 325 files · ~2,714,984 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3482 nodes · 7550 edges · 128 communities (121 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 57 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127

## God Nodes (most connected - your core abstractions)
1. `cn()` - 220 edges
2. `react` - 86 edges
3. `lucide-react` - 58 edges
4. `scripts` - 56 edges
5. `Paso4Cerrar()` - 51 edges
6. `ajustarLogotipo()` - 36 edges
7. `usePedido()` - 34 edges
8. `Reno()` - 29 edges
9. `Partida` - 29 edges
10. `bordadosDeRenglon()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `Preguntas abiertas del ERP (registro, no resueltas)` --conceptually_related_to--> `10 huecos de informacion declarados (no inventar)`  [INFERRED]
  docs/ESTRUCTURA INCIAL PV-NT.md → datos-reales/MASTER-DATOS-REALES.md
- `Lecciones aprendidas del intento anterior (placeholder declarado)` --conceptually_related_to--> `10 huecos de informacion declarados (no inventar)`  [INFERRED]
  docs/referencia-prueba1/lecciones-aprendidas.md → datos-reales/MASTER-DATOS-REALES.md
- `Panel de totales tipo caja registradora, siempre visible` --shares_data_with--> `IVA de dos tasas: 16 % y 8 % en region fronteriza`  [INFERRED]
  docs/PROMPT MAESTRO.md → datos-reales/MASTER-DATOS-REALES.md
- `ajustar()` --indirect_call--> `posicion()`  [INFERRED]
  src/components/erp/AjustarLogotipo.tsx → evals/datos/reglas-posicion-talla.ts
- `debe()` --calls--> `esFallo()`  [EXTRACTED]
  evals/datos/reglas-v33-ajuste.ts → src/lib/ajuste-logo.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Las 9 lineas de producto del catalogo 2026** — datos_reales_catalogo_2026_01_portada_empresa_indice_portada_indice, datos_reales_catalogo_2026_02_linea_vestir_ejecutiva_linea_vestir_ejecutiva, datos_reales_catalogo_2026_03_linea_casual_linea_casual, datos_reales_catalogo_2026_04_playeras_y_gorras_linea_playeras_gorras, datos_reales_catalogo_2026_05_industrial_y_vigilancia_linea_industrial_vigilancia, datos_reales_catalogo_2026_06_hoteleria_y_restaurante_linea_hoteleria_restaurante, datos_reales_catalogo_2026_07_hospitales_linea_hospitales, datos_reales_catalogo_2026_08_chamarras_linea_chamarras, datos_reales_catalogo_2026_09_calzado_linea_calzado, datos_reales_catalogo_2026_00_master_index_catalogo_2026 [EXTRACTED 1.00]
- **Cadena de evidencia de los 6 taps intocables** — docs_auditoria_general_seis_taps_intocables, docs_auditoria_general_par_generar_firmar, docs_auditoria_general_riesgos_simplificacion, docs_auditoria_general_decisiones_seguridad, docs_prompt_maestro_aviso_legal_apartado [EXTRACTED 1.00]

## Communities (128 total, 7 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.04
Nodes (68): @radix-ui/react-dropdown-menu, @radix-ui/react-menubar, @radix-ui/react-select, vaul, Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink (+60 more)

### Community 1 - "Community 1"
Cohesion: 0.09
Nodes (58): base, CLAVES, conCredito, despues, digitCredito, digitSinLogos, efectivoDeMas, incompleto (+50 more)

### Community 2 - "Community 2"
Cohesion: 0.05
Nodes (50): AZUL, ColorRgba, TRANSPARENTE, arrepentida, desde, dos, dosVeces, imposible (+42 more)

### Community 3 - "Community 3"
Cohesion: 0.06
Nodes (59): base(), conPrecio, entradaOk, estilo1, estilo2, LOGO, noEsta, otroEstilo (+51 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (58): AGENTE_COMPLETO, asignaciones, mAgente, mCla, mSuc, norm, normal, PADRON_DE_PRUEBA (+50 more)

### Community 5 - "Community 5"
Cohesion: 0.06
Nodes (55): apagaPendiente, apagaTerminado, ARREGLO_OK, AUTORIZADA, AUTORIZADA_SIN_FIRMA, aviso, LUNES, PASO (+47 more)

### Community 6 - "Community 6"
Cohesion: 0.05
Nodes (45): @supabase/supabase-js, @tanstack/react-start, ref_tanstack_react_start_server, ref_tanstack_react_start_server_entry, attachSupabaseAuth, createSupabaseFetch(), isNewSupabaseApiKey(), requireSupabaseAuth (+37 more)

### Community 7 - "Community 7"
Cohesion: 0.06
Nodes (52): DE_MAS, DIEZ, DOS_PARCIALES, HASTA_ONCE, MARTES, NO_PEDIDO, NUEVE, OCHO (+44 more)

### Community 8 - "Community 8"
Cohesion: 0.06
Nodes (53): antiguo, CLAVES, clavesReales, conHermana, conPuntos, huerfanos, INDICE, LISTO (+45 more)

### Community 9 - "Community 9"
Cohesion: 0.04
Nodes (56): scripts, build, build:dev, datos:importar, datos:probar, datos:probar:ajuste, datos:probar:alta, datos:probar:aro (+48 more)

### Community 10 - "Community 10"
Cohesion: 0.06
Nodes (45): BLANCO_NEGRO, CATALOGO, DEGRADADO, distintos(), e1, e2, e3, e4 (+37 more)

### Community 11 - "Community 11"
Cohesion: 0.05
Nodes (51): A_DOMICILIO, absurdo, COMPLETO, CONTACTO, desconocida, e1, e2, incompleto (+43 more)

### Community 12 - "Community 12"
Cohesion: 0.07
Nodes (51): HILOS, LETRAS, posicion(), aceptaAro(), CATALOGO_HILOS, CATALOGO_LETRAS, CATALOGO_POSICIONES, CATALOGO_PRODUCTO_HILOS (+43 more)

### Community 13 - "Community 13"
Cohesion: 0.04
Nodes (55): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, @hookform/resolvers, input-otp (+47 more)

### Community 14 - "Community 14"
Cohesion: 0.06
Nodes (22): conLogotipoMedido(), pngDePrueba(), enElCatalogo(), pedidoHastaElCierre(), CASOS, hastaElPaso3(), cruzarUmbral(), entrar() (+14 more)

### Community 15 - "Community 15"
Cohesion: 0.04
Nodes (45): description, name, overrides, rolldown, private, sideEffects, type, date-fns (+37 more)

### Community 16 - "Community 16"
Cohesion: 0.06
Nodes (49): BASE, conComa, conViejo, datos, impreso, largo, malEscrito, POSICION (+41 more)

### Community 17 - "Community 17"
Cohesion: 0.05
Nodes (48): CON_DOCS, CON_LOGO_OK, CON_LOGO_SIN_PRECIO, CON_LOGO_SIN_TECNICA, CON_SKU_MUERTO, conApartado(), COT, DESDE_COT (+40 more)

### Community 18 - "Community 18"
Cohesion: 0.05
Nodes (39): clsx, input-otp, @radix-ui/react-accordion, @radix-ui/react-avatar, @radix-ui/react-checkbox, @radix-ui/react-hover-card, @radix-ui/react-popover, @radix-ui/react-progress (+31 more)

### Community 19 - "Community 19"
Cohesion: 0.05
Nodes (46): @radix-ui/react-separator, @radix-ui/react-tooltip, Input, Separator, src_components_ui_sheet_sheet, SheetContent, SheetContentProps, SheetDescription (+38 more)

### Community 20 - "Community 20"
Cohesion: 0.07
Nodes (46): bajado, cabeBien, corto, dosTextos, largo, noCabe, TextoEnLaPrenda(), Texto() (+38 more)

### Community 21 - "Community 21"
Cohesion: 0.07
Nodes (43): DeDondeSale(), anchoTextoPct(), arteAjustadoDe(), ArtePreparado, BordadoCompuesto(), Logo(), LupaDelBordado(), Modelado() (+35 more)

### Community 22 - "Community 22"
Cohesion: 0.07
Nodes (42): aviso, CASOS, DIJO_QUE_SI, envio, envioOtraSuc, ESPERANDO, FISICO, RECHAZADO (+34 more)

### Community 23 - "Community 23"
Cohesion: 0.09
Nodes (38): chico, espalda, grandeEnEspalda, grandeEnPecho, imposible, manga, mediano, mixta (+30 more)

### Community 24 - "Community 24"
Cohesion: 0.10
Nodes (39): datos_reales_derivados_matriz_posiciones, ARO13, diagonal, LIBRE, pecho, r, sinTocar, AjusteDelLogotipo() (+31 more)

### Community 25 - "Community 25"
Cohesion: 0.11
Nodes (39): guardarAgente(), guardarSucursal(), leerAgente(), leerSucursal(), TamanoBordado, Borrador, guardarBorrador(), leerBorrador() (+31 more)

### Community 26 - "Community 26"
Cohesion: 0.08
Nodes (37): BASE, BUENA, gen, m13, mismaEscala, mp, mr, otraEscala (+29 more)

### Community 27 - "Community 27"
Cohesion: 0.05
Nodes (25): AccionesVisita, ALIAS_PRINCIPAL, CAMPOS_DIRECCION_CLIENTE, CAMPOS_PROSPECTO, CONTEXTO_MOSTRADOR, ContextoProspecto, DIRECCION_CLIENTE_VACIA, DireccionCliente (+17 more)

### Community 28 - "Community 28"
Cohesion: 0.08
Nodes (39): CAPTURADO, cm(), conNombre, despues, grandote, losTres, medidas, motivo (+31 more)

### Community 29 - "Community 29"
Cohesion: 0.11
Nodes (28): AltaClienteNuevo(), cambiarRfc(), Seccion, BloqueCliente(), cambiarRfc(), enLetras(), FALTA, LETRAS (+20 more)

### Community 30 - "Community 30"
Cohesion: 0.07
Nodes (37): bien, bloque4, borde, c2, cc, circulo, cl, conMargen (+29 more)

### Community 31 - "Community 31"
Cohesion: 0.08
Nodes (36): altoDeLogo, anchoDeBata, bordadoChico, gorraChico, gorraMediano, lasDos, parcheGrande, pin (+28 more)

### Community 32 - "Community 32"
Cohesion: 0.08
Nodes (35): CLAVES, COMPLETO, copia, DESTINO, faltanEnCopia, mAlta, sinDato, ArchivoConstancia (+27 more)

### Community 33 - "Community 33"
Cohesion: 0.11
Nodes (34): artePara745, base, corrido, cuadrado6, doble, escalaCreciente, escalaMaximaCentrada, escalaMaximaCorrida (+26 more)

### Community 34 - "Community 34"
Cohesion: 0.12
Nodes (34): CATALOGO, cuadro, paleta, xml, holguraDeArea(), medidasEnCmDeArea(), encajarEnElArea(), encajarEnElAro() (+26 more)

### Community 35 - "Community 35"
Cohesion: 0.09
Nodes (24): Cifra(), Dato(), EstadoUmbral, REVELA_MS, Umbral(), VIAJE_MS, TecladoNumerico(), TECLAS (+16 more)

### Community 36 - "Community 36"
Cohesion: 0.12
Nodes (33): piezasDe(), precioPrenda(), listaValida(), aAccion(), buscarLogo(), clavePos(), consultarGuia(), cotizarEscenarios() (+25 more)

### Community 37 - "Community 37"
Cohesion: 0.11
Nodes (31): PanelReno(), estadoDeError(), EstadoEscucha, fabrica(), FabricaDeReconocedor, hayEscucha(), NEGACION, Reconocedor (+23 more)

### Community 38 - "Community 38"
Cohesion: 0.06
Nodes (32): apagadaConTexto, aviso, BASE, basura, centavos, cero, conBasura, conDos (+24 more)

### Community 39 - "Community 39"
Cohesion: 0.08
Nodes (29): completa, compuesta, conPropuesta, conRuido, ficha, ids, llaves, n (+21 more)

### Community 40 - "Community 40"
Cohesion: 0.07
Nodes (28): Caso, CASOS, CON_DOS, CON_LOGO, CON_PEDIDO, Situacion, clave(), ctxDe() (+20 more)

### Community 41 - "Community 41"
Cohesion: 0.09
Nodes (28): BASE, conComillas, hilo(), largo, noCabe, solicitud, trece, tresD (+20 more)

### Community 42 - "Community 42"
Cohesion: 0.12
Nodes (27): datos_reales_negocio_telas_muestra, FichaDelLogotipo(), elegirTela(), Props, TECNICAS, fichaParaImprimir(), medidaDeTamano(), reporteDeCobertura() (+19 more)

### Community 43 - "Community 43"
Cohesion: 0.11
Nodes (28): Dictado, Msj, OPCIONES_TAMANO, rangoPrenda(), src_lib_logos_busqueda_filalogo, buscarPrendas(), AccionPropuesta, buscarProductos() (+20 more)

### Community 44 - "Community 44"
Cohesion: 0.10
Nodes (28): CLASE_PENDIENTE, claseDeFamilia, clasePorFamilia(), LOGOS_SERVICIO, MODELOS_FOTOGRAFIADOS, ORDEN, PRENDAS, tallasDeModelo() (+20 more)

### Community 45 - "Community 45"
Cohesion: 0.11
Nodes (24): BLANCO, ColorRgba, NEGRO, cajaCubre(), colorDeEsquinas(), contarIslas(), distancia(), Duda (+16 more)

### Community 46 - "Community 46"
Cohesion: 0.13
Nodes (25): datos_reales_derivados_tamanos_logotipos_precios, Editor(), clavesDelCatalogoErp(), articulosDe(), ArticuloVariante, opcionesTamanoDe(), orden(), sinPrecio() (+17 more)

### Community 47 - "Community 47"
Cohesion: 0.12
Nodes (21): ChipsOpcion(), OpcionChip, REJILLA, agrupar(), Bloque, FichaDelPedido(), HuecoVivo(), AtajoCantidad (+13 more)

### Community 48 - "Community 48"
Cohesion: 0.12
Nodes (19): RFC-1918, qrcode, react-dom, Estado, LlegaDelCelular(), SobreLaPantalla(), EncuadreConfirmado, Alcance (+11 more)

### Community 49 - "Community 49"
Cohesion: 0.10
Nodes (24): @radix-ui/react-alert-dialog, @radix-ui/react-slot, react-day-picker, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter() (+16 more)

### Community 50 - "Community 50"
Cohesion: 0.10
Nodes (24): CarritoHoja(), CLASES, ETIQUETA, FichaPrenda(), ORDEN, SelectorLogos(), elegir(), TarjetaOpcion() (+16 more)

### Community 51 - "Community 51"
Cohesion: 0.11
Nodes (27): Cargos de digitalizacion ($160) y express ($140) una vez por partida, Los 19 endpoints del backend heredado, El almacen de archivos planos es el bloqueador a resolver junto con el rediseno, Arquitectura 2.0: una ruta, cuatro pestanas, un formulario, Auditoria General del kiosko UNITAM (commit 258a286), 8 bloqueadores heredados que un rediseno no arregla, Plan de 5 etapas (nunca una sexta), Los 5 sumideros de clicks del flujo actual (+19 more)

### Community 52 - "Community 52"
Cohesion: 0.09
Nodes (20): cot, ENC, ENT, grande, nuevo, OPC, PROSPECTO, ps (+12 more)

### Community 53 - "Community 53"
Cohesion: 0.11
Nodes (22): datos_reales_negocio_colores_hilo, enRojo, filas, porClave, aliasDe(), AVISO_SUGERENCIA, CATALOGO_PARA_BUSCAR, CATALOGO_PARA_EMPAREJAR (+14 more)

### Community 54 - "Community 54"
Cohesion: 0.08
Nodes (24): aDomicilio, brechas, CAJA, clavesBordado, clavesEnvio, conBord, conBordado, dir (+16 more)

### Community 55 - "Community 55"
Cohesion: 0.12
Nodes (24): dibujo(), src_lib_aro_posicion_describirtope, paletaColorThief(), tamanoParaDetectar(), Encaje, mapaDesdeSugerencias(), tonosQueImportan(), encogida() (+16 more)

### Community 56 - "Community 56"
Cohesion: 0.15
Nodes (23): masCercanoEnRgbCrudo(), MapaDeHilos(), elegirArea(), quitarHilo(), retirarHilo(), tocarElLogo(), usarHilo(), usarSugerencia() (+15 more)

### Community 57 - "Community 57"
Cohesion: 0.15
Nodes (15): lucide-react, EstadoOrbe, OrbeReno(), DetalleDeBordados(), Paso0Bienvenida(), Paso2Prendas(), Armar(), Bloque (+7 more)

### Community 58 - "Community 58"
Cohesion: 0.08
Nodes (21): agrupado, c, chico, conDry, conHalo, conHuerfana, conNormal, degradado (+13 more)

### Community 59 - "Community 59"
Cohesion: 0.17
Nodes (22): Reno(), aAccionDelChat(), agregar(), alternarVoz(), aplicarBordado(), conPosiciones(), conRespaldo(), decir() (+14 more)

### Community 60 - "Community 60"
Cohesion: 0.12
Nodes (22): ColorCuantizado, agruparTonos(), aLab(), buscarHilo(), confianzaDe(), DELTA_E_ES_FONDO, DELTA_E_IMPERCEPTIBLE, DELTA_E_MISMO_HILO (+14 more)

### Community 61 - "Community 61"
Cohesion: 0.08
Nodes (22): CampoHoja, CAMPOS_HOJA_ERP, ContenedorAuditado, DatosDeLaHoja, DIGITOS_FOLIO, direccionFiscalImpresa(), EstadoDeImpresion, EstadoDeReimpresion (+14 more)

### Community 62 - "Community 62"
Cohesion: 0.08
Nodes (23): compilerOptions, allowImportingTsExtensions, exactOptionalPropertyTypes, jsx, lib, module, moduleResolution, noEmit (+15 more)

### Community 63 - "Community 63"
Cohesion: 0.11
Nodes (10): collections, csv, Genera datos-reales/negocio/colores-hilo.json desde la carta IRIS. La carta de…, Genera src/lib/datos-reales.ts desde los archivos reales de datos-reales/.…, Genera src/lib/precios.ts desde la Lista de Precios OFICIAL. Ejecutar desde la…, io, json, openpyxl (+2 more)

### Community 64 - "Community 64"
Cohesion: 0.13
Nodes (18): conAsignado, conTraspaso, deTienda, enCamino, f1, justo, seExcede, sinDato (+10 more)

### Community 65 - "Community 65"
Cohesion: 0.09
Nodes (22): AccionesDePestana, BRECHAS_DECLARADAS, CambioDePrecios, COLUMNAS_EXCEL, COLUMNAS_QUE_ESPERA_EL_PEGADO, Desajuste, EntradaDeLista, FilaPegada (+14 more)

### Community 66 - "Community 66"
Cohesion: 0.10
Nodes (17): conArte, conBordado, ENC, ENT, listo, medio, OPC, ps (+9 more)

### Community 67 - "Community 67"
Cohesion: 0.11
Nodes (12): Acto, ACTOS, AjusteDelBordado(), conLaRueda(), LUGARES, Props, Props, AjusteDeLogotipo (+4 more)

### Community 68 - "Community 68"
Cohesion: 0.10
Nodes (20): armarFicha(), corregidasAMano(), DigitalizacionDeLaFicha, EntradaDeFicha, FichaLogotipo, hilosDeLaFichaParaElNt(), ImagenDeLaFicha, Pendiente (+12 more)

### Community 69 - "Community 69"
Cohesion: 0.13
Nodes (21): getRouter(), Route, Route, Route, Route, Route, DatosRoute, FileRoutesByFullPath (+13 more)

### Community 70 - "Community 70"
Cohesion: 0.14
Nodes (16): ambiguas, conEdicionMexico, doce, gorras, hilo(), trece, ColorHilo, esEdicionMexico() (+8 more)

### Community 71 - "Community 71"
Cohesion: 0.10
Nodes (21): devDependencies, eslint, eslint-config-prettier, @eslint/js, eslint-plugin-prettier, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+13 more)

### Community 72 - "Community 72"
Cohesion: 0.17
Nodes (18): Contacto, DOMINIOS, guardarContacto(), leerContacto(), listaDe(), Paso1Cliente(), elegir(), buscarDemo() (+10 more)

### Community 73 - "Community 73"
Cohesion: 0.14
Nodes (20): 4 listas de precios reales (MENUDEO, DISTRIBUID, MAYOREO, MED MAYORE), Precio por rango de talla (tallas extendidas mas caras), Captura literal de las 8 pantallas del ERP actual, Listado de Pedidos con 5 pedidos reales, todos ELABORADO, Modal Nuevo Cliente (Datos Generales / Direcciones de Envio), Modal Productos con datos reales (CACSML0B55, lista DISTRIBUID), Patrones de UI detectados en el ERP de escritorio, Preguntas abiertas del ERP (registro, no resueltas) (+12 more)

### Community 74 - "Community 74"
Cohesion: 0.11
Nodes (17): cmdk, @radix-ui/react-dialog, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList (+9 more)

### Community 75 - "Community 75"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 76 - "Community 76"
Cohesion: 0.16
Nodes (15): areasImpreso, areasVinil, arte, comoBordado, comoImpreso, imposibleDeArea, areaMinimaDeTipo(), areaMinimaPara() (+7 more)

### Community 77 - "Community 77"
Cohesion: 0.19
Nodes (15): conLogos, fuentes, pago, sug, logotiposANombreDe(), NOMBRE_MINIMO_PARA_BUSCAR, Sugerencias, sugerirLogos() (+7 more)

### Community 78 - "Community 78"
Cohesion: 0.16
Nodes (14): conceptos, eleccion, faltan, limpio(), nombres3D, partida, partida3D, DocumentoPedido() (+6 more)

### Community 79 - "Community 79"
Cohesion: 0.14
Nodes (15): class-variance-authority, @radix-ui/react-toggle, @radix-ui/react-toggle-group, Alert, AlertDescription, AlertTitle, alertVariants, Badge() (+7 more)

### Community 80 - "Community 80"
Cohesion: 0.11
Nodes (14): ref_node_child_process, ref_node_fs, ref_node_path, archivos, archivos, COLECCIONES, cuenta, DIR (+6 more)

### Community 81 - "Community 81"
Cohesion: 0.11
Nodes (18): CONDICIONES_PAGO, ESTATUS, IVA_FRONTERA, IVA_NACIONAL, LISTAS_PRECIOS, Modelo, MODELOS, PAQUETERIAS (+10 more)

### Community 82 - "Community 82"
Cohesion: 0.11
Nodes (16): datos_reales_negocio_limites_bordado, datos_reales_negocio_tamanos_logotipo, AROS, Cobertura, LIMITE_PUNTOS_MANUAL_MEDIDAS, maximoPara(), MOTIVO_TAMANO_MAXIMO, RanuraDePrevisualizacion (+8 more)

### Community 83 - "Community 83"
Cohesion: 0.14
Nodes (17): NOTION_TOKEN, npx, uvx, fetch, filesystem, git, memory, notion (+9 more)

### Community 84 - "Community 84"
Cohesion: 0.18
Nodes (13): CLAVES, claveExiste(), claveValida(), EstadoClave, MAX_CLAVE, MAX_NOMBRE, motivoClave(), norm() (+5 more)

### Community 85 - "Community 85"
Cohesion: 0.11
Nodes (16): base, bordarEnVinil, comp, conAro, cv0L, cv3L, debe(), espalda (+8 more)

### Community 86 - "Community 86"
Cohesion: 0.24
Nodes (16): ancho, aRgb(), campo(), DIR, escribir(), importarHilos(), importarPosiciones(), importarRegiones() (+8 more)

### Community 87 - "Community 87"
Cohesion: 0.17
Nodes (14): @radix-ui/react-label, react-hook-form, FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext (+6 more)

### Community 88 - "Community 88"
Cohesion: 0.21
Nodes (15): Condicion, CONDICIONES, imagenDe(), marca(), Medicion, medir(), Resumen, resumir() (+7 more)

### Community 89 - "Community 89"
Cohesion: 0.14
Nodes (11): datos_reales_negocio_servicios, dosTamanos, faltan, mismoLogo, objetivo, servicios, sinAcentos(), unaSola (+3 more)

### Community 90 - "Community 90"
Cohesion: 0.17
Nodes (11): BordadoEnLaPrenda(), PropsBordadoEnLaPrenda, Aviso(), TonoAviso, TONOS, EntradaEscala, EscalaDelBordado, escalaDelBordadoEnPx() (+3 more)

### Community 91 - "Community 91"
Cohesion: 0.17
Nodes (15): CLAUDE.md: contexto operativo y reglas duras del proyecto, Jerarquia de fuentes de verdad del proyecto, Reglas duras: cero rastro de terceros, no inventar datos, placeholder honesto, 6 taps intocables, IVA variable, precio por talla, montos en servidor, PII fuera del repo, Regla de fidelidad OCR: marcar lo ambiguo, no adivinarlo, 97 productos curados (525 variantes), Datos sucios reales en el indice de logotipos, 10 huecos de informacion declarados (no inventar), Indice de logotipos de Sucursal Norte (26 859 / 5 085 con arte) (+7 more)

### Community 92 - "Community 92"
Cohesion: 0.17
Nodes (14): embla-carousel-react, Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext (+6 more)

### Community 93 - "Community 93"
Cohesion: 0.24
Nodes (14): Catalogo UNITAM 2026 (base de conocimiento OCR), Taxonomia de prefijos de SKU por familia y linea, Portada, historia de la empresa e indice del catalogo, Linea de vestir y ejecutiva (camisa y blusa gabardina, prefijos CAEJ/BLEJ/CAVS/BLVS), Linea casual (camisa y blusa casual, bermuda, prefijos CACS/BLCS), Linea playeras y gorras (polo performance, prime, dry action, cuello redondo, prefijos PLCS/PLES/PLCCR/GO), Linea industrial y vigilancia (mezclilla, vigilancia, chaleco de seguridad, cinta reflejante), Linea hoteleria y restaurante (filipina, camarista, prefijos BACS/GCCS/CSCS) (+6 more)

### Community 94 - "Community 94"
Cohesion: 0.19
Nodes (14): UNITAM Uniformes: fundada 1956, sede Tampico, +95 sucursales, +1 000 000 de prendas en existencia, Directorio de sucursales del catalogo con domicilio y correo, Catalogo de 27 estatus con categoria y orden sugerido, 9 etapas del ciclo: Administrativo, Almacen, Produccion, Calidad, Distribucion, Logistica, Entrega, Fin, Excepcion, Diccionario de datos del export de pedidos del ERP, 674 claves de sucursal/almacen con conteo de apariciones, 102 sucursales / empresas reales de UNITAM, 14 condiciones de pago reales (+6 more)

### Community 95 - "Community 95"
Cohesion: 0.14
Nodes (11): maximoAroDeLaPosicion, maximoChico, original, r1, r2, r3, r4, r4b (+3 more)

### Community 96 - "Community 96"
Cohesion: 0.16
Nodes (7): ref_styles_css_url, @tanstack/react-query, @tanstack/react-router, ErrorHook, reportarError(), Window, routeTree

### Community 97 - "Community 97"
Cohesion: 0.20
Nodes (9): GUIAS, INDICE, GUIAS, INDICE_GUIAS, Tema, TEMAS, SISTEMA, GLOSARIO (+1 more)

### Community 98 - "Community 98"
Cohesion: 0.23
Nodes (8): HUECO, REPOSO, Caja, centroDe(), dibujable(), Fotograma, transform(), viajeDelOrbe()

### Community 99 - "Community 99"
Cohesion: 0.18
Nodes (12): ref_node_fs_promises, ref_node_url, sharp, DESTINO, GRANDE, main(), MINI, MODULO (+4 more)

### Community 100 - "Community 100"
Cohesion: 0.15
Nodes (11): CARGO_DIGITALIZACION, CARGO_EXPRESS, CARGO_RECORTE_MANGA, NOMBRE_CLASE, TIPOS_LOGO, CtxSituacion, GIROS, precioDeTalla() (+3 more)

### Community 101 - "Community 101"
Cohesion: 0.27
Nodes (12): bordadosDeRenglon(), bloqueDe(), deCierreAHueco(), describirBordados(), EstadoDelPedido, huecosDeArmar(), huecosDeCerrar(), listoParaCerrar() (+4 more)

### Community 102 - "Community 102"
Cohesion: 0.23
Nodes (12): 131 posiciones de bordado con descripcion e instruccion de taller, Diccionario de datos del catalogo de producto y bordado, Modelos genericos con numero de posiciones y tallas disponibles, Las reglas de bordado cubren solo 'Polo Caballero', 9 tallas reales con etiqueta sugerida (XS, 0S, CH, 0M, 0L, XL, 2L, 3L, 4L), 7 tipos de personalizacion: Bordado, Bordado con Aplicacion, Bordado dry action, Gorra, Impreso, Parche, Vinil, 39 combinaciones tipo/tamano de logotipo con precio, 88 modelos base con genero, material, manga, color y rango de precio (+4 more)

### Community 103 - "Community 103"
Cohesion: 0.30
Nodes (9): malas, FolioPartido, folioValido(), LARGO_FOLIO, LARGO_SERIE, normalizarFolio(), partirFolio(), sucursalDeFolio() (+1 more)

### Community 104 - "Community 104"
Cohesion: 0.23
Nodes (10): recharts, ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload() (+2 more)

### Community 105 - "Community 105"
Cohesion: 0.32
Nodes (10): AsiLlego(), Props, delDataUrl(), FichaDelArchivo, LADO_COMODO, leerFichaDelArchivo(), NOMBRE_DEL_TIPO, pesoLegible() (+2 more)

### Community 106 - "Community 106"
Cohesion: 0.29
Nodes (8): datos_reales_negocio_fechas_entrega, AcuerdoEntrega, fechaDesdePlazo(), formatoFecha(), HAY_CATALOGO_DE_PLAZOS, motivoEntrega(), PlazoEntrega, plazosDeSucursal()

### Community 107 - "Community 107"
Cohesion: 0.27
Nodes (9): ARCHIVO, cita(), cuerpo, DIR, faltan, leer(), presentes, SALIDA (+1 more)

### Community 108 - "Community 108"
Cohesion: 0.22
Nodes (5): datos_reales_negocio_arte_logotipo_erp, margenTolerado, Percentiles, resolucionMax, tamanos

### Community 109 - "Community 109"
Cohesion: 0.22
Nodes (8): description, exports, ./css, main, name, private, type, version

### Community 110 - "Community 110"
Cohesion: 0.25
Nodes (8): @radix-ui/react-navigation-menu, NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport

### Community 111 - "Community 111"
Cohesion: 0.33
Nodes (6): CENSO, CONTEO, DatoDeNegocio, DE_LAS_COLABORADORAS, Estado, COLOR

### Community 112 - "Community 112"
Cohesion: 0.25
Nodes (9): aliasValido(), avisosDeConversion(), exigeAgente(), exigePrioridad(), faltaDireccionCliente(), faltaParaPerdido(), faltaParaProspecto(), tieneComoLocalizarlo() (+1 more)

### Community 113 - "Community 113"
Cohesion: 0.29
Nodes (5): PasoDeBitacora(), porqueDe(), Regla, REGLAS, Respaldo

### Community 114 - "Community 114"
Cohesion: 0.25
Nodes (7): color, duration, easing, fontSize, shadow, space, tokens

### Community 115 - "Community 115"
Cohesion: 0.33
Nodes (7): IVA de dos tasas: 16 % y 8 % en region fronteriza, Aviso legal del apartado: sin modificacion, devolucion ni cancelacion tras facturar, Modal Observaciones con aviso legal precargado y direccion de entrega, Pantalla Nuevo Pedido (la mas usada), 8 toggles del pedido (Surtir Parcial, P. Danadas, Todo MC, Recuperar, IVA Desglosado, incluir $ logotipo/cinta, Cambiar Lista Precios), Panel de totales tipo caja registradora, siempre visible, Tabla de partidas del pedido (15 columnas)

### Community 116 - "Community 116"
Cohesion: 0.29
Nodes (5): ctx, ESCENARIOS, partida, ELECCION_INICIAL, Contexto

### Community 117 - "Community 117"
Cohesion: 0.43
Nodes (6): publicarLogo, validar(), comprimir(), Route, Subir(), manejar()

### Community 118 - "Community 118"
Cohesion: 0.67
Nodes (3): contenedoresConSobrepeso(), motivoSobrepeso(), sobrepasaPeso()

### Community 119 - "Community 119"
Cohesion: 0.67
Nodes (3): avisoDeOrdenDeColumnas(), columnaExcelDe(), desajusteExcelContraPantalla()

### Community 120 - "Community 120"
Cohesion: 0.67
Nodes (3): interpretarPrecio(), leerPegado(), revisarGuardado()

## Knowledge Gaps
- **1241 isolated node(s):** `ErrorHook`, `Window`, `description`, `./css`, `main` (+1236 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1485 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Community 18` to `Community 0`, `Community 1`, `Community 2`, `Community 15`, `Community 16`, `Community 19`, `Community 21`, `Community 23`, `Community 24`, `Community 25`, `Community 29`, `Community 33`, `Community 35`, `Community 37`, `Community 39`, `Community 42`, `Community 43`, `Community 47`, `Community 48`, `Community 49`, `Community 50`, `Community 56`, `Community 57`, `Community 66`, `Community 67`, `Community 72`, `Community 74`, `Community 79`, `Community 87`, `Community 88`, `Community 90`, `Community 92`, `Community 96`, `Community 104`, `Community 105`, `Community 110`, `Community 117`?**
  _High betweenness centrality (0.190) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `Community 57` to `Community 0`, `Community 1`, `Community 2`, `Community 15`, `Community 16`, `Community 18`, `Community 19`, `Community 21`, `Community 23`, `Community 24`, `Community 29`, `Community 33`, `Community 35`, `Community 39`, `Community 42`, `Community 43`, `Community 47`, `Community 48`, `Community 49`, `Community 50`, `Community 56`, `Community 66`, `Community 67`, `Community 72`, `Community 74`, `Community 78`, `Community 88`, `Community 90`, `Community 92`, `Community 105`, `Community 110`, `Community 117`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Why does `scripts` connect `Community 9` to `Community 15`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **What connects `ErrorHook`, `Window`, `description` to the rest of the system?**
  _1241 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.04305931948208371 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.08878968253968254 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05499735589635114 - nodes in this community are weakly interconnected._