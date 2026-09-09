# -*- coding: utf-8 -*-
import json, re
from pathlib import Path
ROOT = r"C:\Users\SISTEMAS 11\Documents\UNITAM PRUEBA 2 PV-NT"
def sf(rel): return ROOT + "\\" + rel.replace("/", "\\")
def nid(rel, ent):
    stem = re.sub(r"\.[^./]+$", "", rel)
    a = "_".join(re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_") for s in stem.split("/"))
    b = re.sub(r"[^a-z0-9]+", "_", ent.lower()).strip("_")
    return re.sub(r"_+", "_", a + "_" + b)

N, E, H = [], [], []
def node(rel, ent, label, ft="concept", loc=None, rationale=None):
    d = {"id": nid(rel, ent), "label": label, "file_type": ft, "source_file": sf(rel),
         "source_location": loc, "source_url": None, "captured_at": None,
         "author": None, "contributor": None}
    if rationale: d["rationale"] = rationale
    N.append(d); return d["id"]
def edge(s, t, rel_, conf, score, rel_file, loc=None):
    E.append({"source": s, "target": t, "relation": rel_, "confidence": conf,
              "confidence_score": score, "source_file": sf(rel_file),
              "source_location": loc, "weight": 1.0})
def hyper(hid, label, nodes, rel_, conf, score, rel_file):
    H.append({"id": hid, "label": label, "nodes": nodes, "relation": rel_,
              "confidence": conf, "confidence_score": score, "source_file": sf(rel_file)})

# ============ 1. MASTER DE DATOS REALES ============
M = "datos-reales/MASTER-DATOS-REALES.md"
m_master   = node(M, "master datos reales", "MASTER de Datos Reales UNITAM PV-NT", "document", "§0",
    rationale="Existe para que ningun dato del proyecto se estime: cada cifra declara su archivo de origen medido.")
m_erp      = node(M, "export erp 2026", "Export del ERP ene-ago 2026 (2 047 255 renglones)", "document", "§1")
m_suc      = node(M, "102 sucursales reales", "102 sucursales / empresas reales de UNITAM", "concept", "§1.1",
    rationale="Resuelve el bloqueador 12.1 #1 de la auditoria: la semilla de PRUEBA 1 tenia una sola sucursal ('Piloto') y el indice de logos otra ('Norte').")
m_est      = node(M, "27 estatus pedido", "27 estatus reales del ciclo de vida del pedido", "concept", "§1.2",
    rationale="El ERP expone enums crudos (ELABORADO, EN_PEDIDO); la UI nueva los traduce a etiquetas humanas con color sin perder el codigo interno.")
m_listas   = node(M, "4 listas de precios", "4 listas de precios reales (MENUDEO, DISTRIBUID, MAYOREO, MED MAYORE)", "concept", "§1.3")
m_pago     = node(M, "14 condiciones de pago", "14 condiciones de pago reales", "concept", "§1.4")
m_iva      = node(M, "iva dos tasas", "IVA de dos tasas: 16 % y 8 % en region fronteriza", "concept", "§1.5",
    rationale="264 070 renglones reales llevan 8 %. Hardcodear 16 % rompe el total en Tijuana, Mexicali, Cd. Juarez, Reynosa y Piedras Negras.")
m_docs     = node(M, "5 tipos documento", "5 tipos de documento del ERP (BO, DE, BC, EC)", "concept", "§1.6")
m_paq      = node(M, "paqueterias almacenes", "Paqueterias y almacenes de despacho reales", "concept", "§1.7")
m_usr      = node(M, "777 usuarios captura", "777 usuarios de captura distintos", "concept", "§1.8",
    rationale="Confirma el patron de trazabilidad automatica usuario + sucursal que el ERP actual bloquea en solo lectura.")
m_prod     = node(M, "97 productos curados", "97 productos curados (525 variantes)", "concept", "§2.1")
m_skus     = node(M, "442 skus con precio", "442 SKUs con precio de lista MENUDEO", "concept", "§2.2")
m_sku_pat  = node(M, "sku codifica talla", "El SKU codifica la talla en su sufijo", "rationale", "§2.2",
    rationale="En el ERP la talla no es un campo aparte: es parte de la clave (PLCCRMLA3710U + 0L). Por eso el modal Productos lista tallas como renglones y el precio puede cambiar entre tallas del mismo modelo.")
m_precio   = node(M, "precio por rango talla", "Precio por rango de talla (tallas extendidas mas caras)", "concept", "§2.3",
    rationale="Confirmado en dos fuentes: el screenshot del ERP (32-44 a $276.72 vs 46-52 a $293.97) y la auditoria (98 de 128 combinaciones SKU+color). Implica que no existe precio unico por partida.")
m_pos      = node(M, "9548 reglas posicion", "9 548 reglas de posicion de bordado (131 combinaciones)", "concept", "§3.1")
m_tam      = node(M, "39 tamanos logotipo", "39 tamanos/tipos de logotipo con precio", "concept", "§3.2")
m_logo_sku = node(M, "logotipo es articulo", "El logotipo es un articulo con SKU propio", "rationale", "§3.2",
    rationale="LG018A, LGCBS0 y similares se cobran por paquete (PAQ/5, PAQ/25), no por pieza ni como cargo abstracto.")
m_norte    = node(M, "indice logos norte", "Indice de logotipos de Sucursal Norte (26 859 / 5 085 con arte)", "concept", "§3.3")
m_sucio    = node(M, "datos sucios logos", "Datos sucios reales en el indice de logotipos", "rationale", "§3.3",
    rationale="3 829 renglones sin clave_cliente, 3 436 con null, 2 143 con la cadena literal 'NULL' y claves genericas de mostrador: el buscador no puede asumir clave de cliente presente.")
m_marca    = node(M, "tokens marca reales", "Tokens de marca extraidos en vivo de unitam.com", "concept", "§5",
    rationale="navy #081d3e y azure #1979c3 salen de getComputedStyle en el sitio real, no de una estimacion por captura; un #4a9eff previo era una aproximacion equivocada.")
m_cargos   = node(M, "cargos por partida", "Cargos de digitalizacion ($160) y express ($140) una vez por partida", "concept", "§6",
    rationale="Cobrarlos por renglon multiplicaria $300 por el numero de tallas del pedido.")
m_priv     = node(M, "privacidad fuera repo", "Datos personales fuera del repositorio", "concept", "§7",
    rationale="El CSV del ERP trae 75 915 RFC; leads y pedidos traen nombre, WhatsApp y firma. Se quedan en su proyecto de origen y el RFC nunca se indexa.")
m_huecos   = node(M, "huecos declarados", "10 huecos de informacion declarados (no inventar)", "concept", "§8",
    rationale="Principio de placeholder honesto aplicado a los datos: lo que falta se marca como pendiente en vez de rellenarse a ojo.")

for x in (m_erp, m_prod, m_skus, m_pos, m_tam, m_norte, m_marca, m_cargos, m_priv, m_huecos):
    edge(m_master, x, "references", "EXTRACTED", 1.0, M)
for x in (m_suc, m_est, m_listas, m_pago, m_iva, m_docs, m_paq, m_usr):
    edge(m_erp, x, "references", "EXTRACTED", 1.0, M, "§1")
edge(m_skus, m_sku_pat, "rationale_for", "EXTRACTED", 1.0, M, "§2.2")
edge(m_sku_pat, m_precio, "conceptually_related_to", "INFERRED", 0.95, M)
edge(m_listas, m_precio, "shares_data_with", "EXTRACTED", 1.0, M, "§2.3")
edge(m_tam, m_logo_sku, "rationale_for", "EXTRACTED", 1.0, M, "§3.2")
edge(m_norte, m_sucio, "rationale_for", "EXTRACTED", 1.0, M, "§3.3")
edge(m_iva, m_suc, "shares_data_with", "EXTRACTED", 1.0, M, "§1.5")
edge(m_pos, m_tam, "conceptually_related_to", "EXTRACTED", 1.0, M, "§3")

# ============ 2. DERIVADOS Y TABLAS LIMPIAS DEL ERP ============
CE = "datos-reales/erp/catalogo_estatus.csv"
d_est = node(CE, "catalogo estatus", "Catalogo de 27 estatus con categoria y orden sugerido", "document")
d_etapas = node(CE, "nueve etapas", "9 etapas del ciclo: Administrativo, Almacen, Produccion, Calidad, Distribucion, Logistica, Entrega, Fin, Excepcion", "concept",
    rationale="El pedido no es lineal: pasa por bordados, serigrafia y arreglos, y por tres niveles de auditoria (AUDITADO, AUDITADO RETRABAJO, AUDITADO DEMP).")
edge(d_est, d_etapas, "references", "EXTRACTED", 1.0, CE)
edge(d_est, m_est, "shares_data_with", "EXTRACTED", 1.0, CE)

SU = "datos-reales/erp/sucursales.csv"
d_suc = node(SU, "sucursales conteo", "674 claves de sucursal/almacen con conteo de apariciones", "document")
edge(d_suc, m_suc, "shares_data_with", "EXTRACTED", 1.0, SU)

DD = "datos-reales/erp/DICCIONARIO-DATOS-pedidos.md"
d_dic = node(DD, "diccionario pedidos", "Diccionario de datos del export de pedidos del ERP", "document")
edge(d_dic, m_erp, "references", "EXTRACTED", 1.0, DD)
edge(d_dic, d_est, "references", "EXTRACTED", 1.0, DD)
edge(d_dic, d_suc, "references", "EXTRACTED", 1.0, DD)

TA = "datos-reales/catalogo-bordado/tallas.csv"
d_tal = node(TA, "nueve tallas", "9 tallas reales con etiqueta sugerida (XS, 0S, CH, 0M, 0L, XL, 2L, 3L, 4L)", "document",
    rationale="El codigo real (0S/0M/0L) no es la etiqueta que ve el cliente; se cargan las dos formas a proposito porque el codigo conecta con las medidas de bordado.")
edge(d_tal, m_precio, "shares_data_with", "EXTRACTED", 1.0, TA)

VP = "datos-reales/catalogo-bordado/variantes_producto.csv"
d_var = node(VP, "88 modelos base", "88 modelos base con genero, material, manga, color y rango de precio", "document")
edge(d_var, m_skus, "shares_data_with", "EXTRACTED", 1.0, VP)
edge(d_var, d_tal, "shares_data_with", "EXTRACTED", 1.0, VP)

CP = "datos-reales/catalogo-bordado/catalogo_posiciones.csv"
d_pos = node(CP, "131 posiciones bordado", "131 posiciones de bordado con descripcion e instruccion de taller", "document",
    rationale="Cada clave es una instruccion literal de produccion ('BORDAR LOGOTIPO MANGA DERECHA A 2CM DE COSTURA DE BASTILLA PARA ARRIBA'), no una etiqueta de UI.")
edge(d_pos, m_pos, "shares_data_with", "EXTRACTED", 1.0, CP)

MB = "datos-reales/catalogo-bordado/modelos_bordado.csv"
d_mod = node(MB, "modelos bordado", "Modelos genericos con numero de posiciones y tallas disponibles", "document")
d_solo_polo = node(MB, "solo polo caballero", "Las reglas de bordado cubren solo 'Polo Caballero'", "rationale",
    rationale="Hueco declarado: el Excel de posiciones no cubre bata clinica, filipina ni linea industrial. No se extrapola a otras familias.")
edge(d_mod, d_pos, "shares_data_with", "EXTRACTED", 1.0, MB)
edge(d_mod, d_solo_polo, "rationale_for", "EXTRACTED", 1.0, MB)
edge(d_solo_polo, m_huecos, "references", "EXTRACTED", 1.0, MB)

TL = "datos-reales/catalogo-bordado/tamanos_logotipos.csv"
d_tam = node(TL, "tamanos logotipos", "39 combinaciones tipo/tamano de logotipo con precio", "document")
d_tipos = node(TL, "siete tipos personalizacion", "7 tipos de personalizacion: Bordado, Bordado con Aplicacion, Bordado dry action, Gorra, Impreso, Parche, Vinil", "concept")
edge(d_tam, d_tipos, "references", "EXTRACTED", 1.0, TL)
edge(d_tam, m_tam, "shares_data_with", "EXTRACTED", 1.0, TL)

DC = "datos-reales/catalogo-bordado/DICCIONARIO-DATOS-catalogo.md"
d_dic2 = node(DC, "diccionario catalogo", "Diccionario de datos del catalogo de producto y bordado", "document")
for x in (d_tal, d_var, d_pos, d_mod, d_tam):
    edge(d_dic2, x, "references", "EXTRACTED", 1.0, DC)

# ============ 3. CATALOGO COMERCIAL 2026 ============
C0 = "datos-reales/catalogo-2026/00_MASTER_INDEX.md"
c_idx = node(C0, "catalogo 2026", "Catalogo UNITAM 2026 (base de conocimiento OCR)", "document")
c_ocr = node(C0, "fidelidad ocr", "Regla de fidelidad OCR: marcar lo ambiguo, no adivinarlo", "rationale",
    rationale="El PDF no tiene capa de texto; los codigos se recuperaron por OCR y pueden traer errores de reconocimiento. Para decisiones que dependan de un SKU exacto se marca la incertidumbre.")
c_emp = node(C0, "unitam empresa", "UNITAM Uniformes: fundada 1956, sede Tampico, +95 sucursales, +1 000 000 de prendas en existencia", "concept")
edge(c_idx, c_ocr, "rationale_for", "EXTRACTED", 1.0, C0)
edge(c_idx, c_emp, "references", "EXTRACTED", 1.0, C0)
edge(c_emp, m_suc, "conceptually_related_to", "INFERRED", 0.85, C0)
edge(c_ocr, m_huecos, "conceptually_related_to", "INFERRED", 0.85, C0)

lineas = [
 ("01_portada_empresa_indice.md", "portada indice", "Portada, historia de la empresa e indice del catalogo"),
 ("02_linea_vestir_ejecutiva.md", "linea vestir ejecutiva", "Linea de vestir y ejecutiva (camisa y blusa gabardina, prefijos CAEJ/BLEJ/CAVS/BLVS)"),
 ("03_linea_casual.md", "linea casual", "Linea casual (camisa y blusa casual, bermuda, prefijos CACS/BLCS)"),
 ("04_playeras_y_gorras.md", "linea playeras gorras", "Linea playeras y gorras (polo performance, prime, dry action, cuello redondo, prefijos PLCS/PLES/PLCCR/GO)"),
 ("05_industrial_y_vigilancia.md", "linea industrial vigilancia", "Linea industrial y vigilancia (mezclilla, vigilancia, chaleco de seguridad, cinta reflejante)"),
 ("06_hoteleria_y_restaurante.md", "linea hoteleria restaurante", "Linea hoteleria y restaurante (filipina, camarista, prefijos BACS/GCCS/CSCS)"),
 ("07_hospitales.md", "linea hospitales", "Linea hospitales (bata, pijama quirurgica, antifluido, antimicrobial, four way stretch, prefijos BAHS/JQHS)"),
 ("08_chamarras.md", "linea chamarras", "Linea chamarras (mezclilla, capitonada, cazadora, con gorro, cinta reflejante, prefijo CHIS)"),
 ("09_calzado.md", "linea calzado", "Linea calzado (bota de trabajo, bota petrolera, calzado ligero, prefijo ZA; tallas 23-30)"),
]
c_nodes = []
for f, ent, lab in lineas:
    rel = "datos-reales/catalogo-2026/" + f
    i = node(rel, ent, lab, "document")
    c_nodes.append(i)
    edge(c_idx, i, "references", "EXTRACTED", 1.0, C0)

C10 = "datos-reales/catalogo-2026/10_sucursales.md"
c_suc = node(C10, "directorio sucursales", "Directorio de sucursales del catalogo con domicilio y correo", "document")
edge(c_idx, c_suc, "references", "EXTRACTED", 1.0, C0)
edge(c_suc, m_suc, "conceptually_related_to", "INFERRED", 0.85, C10)
edge(c_suc, d_suc, "semantically_similar_to", "INFERRED", 0.85, C10)

C11 = "datos-reales/catalogo-2026/11_cierre.md"
c_fin = node(C11, "cierre catalogo", "Cierre del catalogo: 'mas de 100 sucursales por toda la Republica Mexicana', desde 1956", "document")
edge(c_idx, c_fin, "references", "EXTRACTED", 1.0, C0)

c_tax = node(C0, "taxonomia sku", "Taxonomia de prefijos de SKU por familia y linea", "rationale",
    rationale="El SKU es compuesto y legible: familia (PL playera, CA camisa, BL blusa, BA bata, CH chamarra, GO gorra, ZA calzado, JQ pijama quirurgica) + linea (EJ ejecutiva, CS casual, VS vestir, HS hospitales, IS industrial) + corte/manga (ML manga larga, TC/TP manga corta, CCR cuello redondo) + modelo + genero (C caballero, D dama, U unisex) + talla. Es la clave para mapear catalogo comercial contra SKUs del ERP.")
edge(c_tax, m_sku_pat, "semantically_similar_to", "INFERRED", 0.95, C0)
edge(c_tax, m_skus, "references", "INFERRED", 0.95, C0)
for i in c_nodes: edge(i, c_tax, "conceptually_related_to", "INFERRED", 0.85, C0)
hyper("catalogo_2026_lineas", "Las 9 lineas de producto del catalogo 2026", c_nodes + [c_idx], "form", "EXTRACTED", 1.0, C0)

# ============ 4. DOCUMENTOS DE ARRANQUE DEL PROYECTO ============
PM = "docs/PROMPT MAESTRO.md"
p_maestro = node(PM, "prompt maestro", "Prompt maestro: rediseno de la plataforma de levantamiento de pedidos", "document")
p_mision  = node(PM, "trasladar 100 por ciento", "Trasladar el 100 % de la funcionalidad del ERP, no reinventar el negocio", "rationale", "§0",
    rationale="Cada campo, boton y columna del sistema viejo representa una funcion que el negocio usa hoy; donde el patron de UX es malo se conserva la funcion y se resuelve visualmente.")
p_nav     = node(PM, "mapa navegacion ventas", "Mapa de navegacion: 24 items del modulo Ventas + CRM, Distribucion y Compras", "concept", "§3")
p_nuevo   = node(PM, "nuevo pedido", "Pantalla Nuevo Pedido (la mas usada)", "concept", "§4.1")
p_totales = node(PM, "panel totales caja", "Panel de totales tipo caja registradora, siempre visible", "concept", "§4.1",
    rationale="El monto final debe seguir siendo el elemento mas prominente durante toda la captura; se hereda el concepto del display verde sobre negro del ERP con estetica moderna.")
p_partidas= node(PM, "tabla partidas", "Tabla de partidas del pedido (15 columnas)", "concept", "§4.1")
p_opciones= node(PM, "opciones pedido", "8 toggles del pedido (Surtir Parcial, P. Danadas, Todo MC, Recuperar, IVA Desglosado, incluir $ logotipo/cinta, Cambiar Lista Precios)", "concept", "§4.1")
p_bordados= node(PM, "bordados impresiones", "Seccion Bordados e Impresiones con logotipo y posicion", "concept", "§4.1")
p_observ  = node(PM, "modal observaciones", "Modal Observaciones con aviso legal precargado y direccion de entrega", "concept", "§4.1")
p_legal   = node(PM, "aviso legal apartado", "Aviso legal del apartado: sin modificacion, devolucion ni cancelacion tras facturar", "concept", "§5",
    rationale="Es regla de negocio explicita, no solo texto: debe traducirse en validaciones reales del sistema, con comprobante firmado obligatorio para la entrega.")
p_selector= node(PM, "selector productos", "Selector de Productos con tabla de tallas e inventario multinivel", "concept", "§4.2",
    rationale="Es el componente critico de captura de linea; la tabla de tallas es el corazon de la operacion y decide si se puede vender una talla hoy.")
p_inv     = node(PM, "inventario multinivel", "Inventario multinivel: almacen, tienda, traspaso, programado, maximo, transito, planeado", "concept", "§4.2")
p_listado = node(PM, "listado pedidos", "Listado de Pedidos con filtros, reportes y semaforo de envio", "concept", "§4.3")
p_cotiz   = node(PM, "cotizaciones", "Cotizaciones y el ciclo cotizacion -> pedido", "concept", "§4.4")
p_cliente = node(PM, "alta cliente", "Alta de Cliente con cumplimiento fiscal SAT", "concept", "§4.5")
p_sat     = node(PM, "cumplimiento sat", "Cumplimiento fiscal SAT: RFC, Regimen Fiscal, Uso de CFDI", "concept", "§4.5",
    rationale="Requisito no negociable: el sistema factura CFDI, asi que los catalogos deben ser los oficiales vigentes, no listas locales.")
p_deuda   = node(PM, "deuda ux heredada", "8 deudas de UX del ERP actual a corregir", "concept", "§6",
    rationale="Placeholders '[EditValue is null]', enums crudos como estatus, fechas '01-ene.-0001', exceso de modales, ribbon sin jerarquia, tablas truncadas, inventario solo numerico y diseno solo para mouse.")
p_visual  = node(PM, "prioridades visuales", "Prioridades de diseno: contraste, color como lenguaje de estado, velocidad de captura", "concept", "§7")
p_tablet  = node(PM, "uso en tablet", "Debe funcionar en tablet de mostrador con teclado numerico", "concept", "§6")

for x in (p_mision, p_nav, p_nuevo, p_selector, p_listado, p_cotiz, p_cliente, p_deuda, p_visual):
    edge(p_maestro, x, "references", "EXTRACTED", 1.0, PM)
for x in (p_totales, p_partidas, p_opciones, p_bordados, p_observ):
    edge(p_nuevo, x, "references", "EXTRACTED", 1.0, PM, "§4.1")
edge(p_observ, p_legal, "references", "EXTRACTED", 1.0, PM, "§4.1")
edge(p_selector, p_inv, "references", "EXTRACTED", 1.0, PM, "§4.2")
edge(p_cliente, p_sat, "references", "EXTRACTED", 1.0, PM, "§4.5")
edge(p_deuda, p_tablet, "conceptually_related_to", "EXTRACTED", 1.0, PM, "§6")
edge(p_deuda, p_visual, "rationale_for", "EXTRACTED", 1.0, PM)
edge(p_selector, m_precio, "shares_data_with", "EXTRACTED", 1.0, PM, "§4.2")
edge(p_selector, m_listas, "shares_data_with", "EXTRACTED", 1.0, PM, "§4.2")
edge(p_bordados, m_pos, "shares_data_with", "EXTRACTED", 1.0, PM, "§4.1")
edge(p_bordados, d_pos, "shares_data_with", "INFERRED", 0.95, PM)
edge(p_listado, m_est, "shares_data_with", "EXTRACTED", 1.0, PM, "§4.3")
edge(p_nuevo, m_iva, "shares_data_with", "INFERRED", 0.95, PM)
edge(p_totales, m_iva, "shares_data_with", "INFERRED", 0.95, PM)

EI = "docs/ESTRUCTURA INCIAL PV-NT.md"
e_estr = node(EI, "estructura inicial", "Captura literal de las 8 pantallas del ERP actual", "document")
e_img7 = node(EI, "modal productos datos reales", "Modal Productos con datos reales (CACSML0B55, lista DISTRIBUID)", "document", "Imagen 7")
e_img6 = node(EI, "listado pedidos real", "Listado de Pedidos con 5 pedidos reales, todos ELABORADO", "document", "Imagen 6")
e_img8 = node(EI, "modal nuevo cliente", "Modal Nuevo Cliente (Datos Generales / Direcciones de Envio)", "document", "Imagen 8")
e_patrones = node(EI, "patrones ui erp", "Patrones de UI detectados en el ERP de escritorio", "concept",
    rationale="Ribbon Office con grupos etiquetados, modales para subtareas, campos calculados en gris, badges de notificacion (Aut Logos 9, Prospectos 15) y semaforo de color para el estatus de paqueteria.")
e_pend = node(EI, "preguntas abiertas erp", "Preguntas abiertas del ERP (registro, no resueltas)", "concept",
    rationale="Se registran sin resolver para no inventar: Super Fast, Complemento, Reutilizar, Todo MC, menus CRM/Distribucion/Compras, tabs Cintas y Entregas, y la semantica de Trasp./Progr./Max/Trans/Planea.")
edge(e_estr, e_img7, "references", "EXTRACTED", 1.0, EI)
edge(e_estr, e_img6, "references", "EXTRACTED", 1.0, EI)
edge(e_estr, e_img8, "references", "EXTRACTED", 1.0, EI)
edge(e_estr, e_patrones, "references", "EXTRACTED", 1.0, EI)
edge(e_estr, e_pend, "references", "EXTRACTED", 1.0, EI)
edge(p_maestro, e_estr, "cites", "EXTRACTED", 1.0, PM, "§8")
edge(e_img7, p_selector, "references", "EXTRACTED", 1.0, EI, "Imagen 7")
edge(e_img7, m_precio, "references", "EXTRACTED", 1.0, EI, "Imagen 7")
edge(e_img6, p_listado, "references", "EXTRACTED", 1.0, EI, "Imagen 6")
edge(e_img8, p_cliente, "references", "EXTRACTED", 1.0, EI, "Imagen 8")
edge(e_patrones, p_deuda, "rationale_for", "EXTRACTED", 1.0, EI)
edge(e_pend, m_huecos, "conceptually_related_to", "INFERRED", 0.95, EI)

AU = "docs/AUDITORIA GENERAL.md"
a_aud = node(AU, "auditoria general", "Auditoria General del kiosko UNITAM (commit 258a286)", "document")
a_taps = node(AU, "seis taps intocables", "Los 6 taps que NO se pueden quitar", "concept", "§3",
    rationale="Cada uno existe por razon legal, contractual o de evidencia: consentimiento (LFPDPPP), activar bordado por eleccion, elegir logo o texto, generar la imagen que el cliente ve, el trazo de firma y el acto de confirmar.")
a_firma = node(AU, "par generar firmar", "El par generar -> firmar es no negociable", "rationale", "§3.1",
    rationale="Hasta v24 un solo clic generaba y confirmaba el bordado; v25 lo partio a proposito porque un clic unico no deja constancia de que el cliente vio y aprobo el diseno. Volver a fusionarlos destruye la cadena de evidencia de v25+v26.")
a_sumideros = node(AU, "cinco sumideros clicks", "Los 5 sumideros de clicks del flujo actual", "concept", "§2")
a_endpoints = node(AU, "19 endpoints", "Los 19 endpoints del backend heredado", "concept", "§4.1")
a_adapt = node(AU, "nueve adaptadores", "Los 9 adaptadores de integracion", "concept", "§4.2",
    rationale="Regla dura B.8: ningun modulo llama al sistema interno directamente. Es lo que permite cambiar la integracion sin tocar la app.")
a_seg = node(AU, "decisiones seguridad", "Decisiones de seguridad ya tomadas (no se re-discuten)", "concept", "§4.4",
    rationale="CSP explicita, rate limit global con assets en allowList, firma validada por bytes, nombre de archivo de la firma desde el servidor, QR aislado por sala, y montos calculados solo en backend.")
a_modelo = node(AU, "modelo de datos", "Modelo de datos y separacion de privacidad", "concept", "§6",
    rationale="leads (nombre + WhatsApp) vive en tabla aparte de pedidos desde el dia uno; direccionEnvio va colgada del pedido y nunca dentro de leads.")
a_concep = node(AU, "vocabulario proyecto", "Vocabulario del proyecto: placeholder honesto, mock honesto, friccion intencional, partida comercial, curva de tallas, adaptador, fallar cerrado, terminado", "concept", "§7")
a_bloq = node(AU, "bloqueadores heredados", "8 bloqueadores heredados que un rediseno no arregla", "concept", "§8")
a_store = node(AU, "almacen archivos planos", "El almacen de archivos planos es el bloqueador a resolver junto con el rediseno", "rationale", "§8.1",
    rationale="pedidos.json y leads.json se leen completos en cada consulta; el 2.0 promete autoguardado y borrador persistente, que son justo mas lecturas y escrituras sobre ese archivo. No aguanta 100 sucursales.")
a_4tabs = node(AU, "arquitectura cuatro pestanas", "Arquitectura 2.0: una ruta, cuatro pestanas, un formulario", "concept", "§9")
a_riesgos = node(AU, "riesgos simplificacion", "4 riesgos de la simplificacion", "concept", "§11",
    rationale="El mas caro es que la firma pierda su objeto; le siguen placeholders que se vuelven silenciosos, friccion intencional que se pierde, y un estado unico que se vuelve fragil al perder las validaciones que hoy hace cada pantalla.")
a_etapas = node(AU, "cinco etapas", "Plan de 5 etapas (nunca una sexta)", "concept", "§12")
a_p0 = node(AU, "clasificacion prioridad", "Clasificacion P0-P3 para economia de tokens", "concept", "§7.1")

for x in (a_taps, a_sumideros, a_endpoints, a_adapt, a_seg, a_modelo, a_concep, a_bloq, a_4tabs, a_riesgos, a_etapas, a_p0):
    edge(a_aud, x, "references", "EXTRACTED", 1.0, AU)
edge(a_taps, a_firma, "rationale_for", "EXTRACTED", 1.0, AU, "§3.1")
edge(a_riesgos, a_firma, "references", "EXTRACTED", 1.0, AU, "§11")
edge(a_bloq, a_store, "rationale_for", "EXTRACTED", 1.0, AU, "§8.1")
edge(a_bloq, m_suc, "references", "EXTRACTED", 1.0, AU, "§8")
edge(a_modelo, m_priv, "conceptually_related_to", "EXTRACTED", 1.0, AU, "§6")
edge(a_aud, m_marca, "references", "EXTRACTED", 1.0, AU, "§5.1")
edge(a_aud, m_cargos, "references", "EXTRACTED", 1.0, AU, "§5.3")
edge(a_concep, m_huecos, "conceptually_related_to", "INFERRED", 0.85, AU)
edge(a_4tabs, p_maestro, "semantically_similar_to", "INFERRED", 0.75, AU)
hyper("seis_taps_intocables", "Cadena de evidencia de los 6 taps intocables",
      [a_taps, a_firma, a_riesgos, a_seg, p_legal], "form", "EXTRACTED", 1.0, AU)

PA = "docs/PROMPT ARRANQUE.md"
r_arr = node(PA, "prompt arranque v27", "Prompt de arranque v27: rediseno 2.0 en 4 pasos, -50 % de clicks minimo", "document")
r_meta = node(PA, "meta taps", "Meta de taps: piso duro 18, objetivo 11 (hoy 37)", "concept", "§1")
r_efic = node(PA, "reglas eficiencia", "Reglas de eficiencia: incremental por pestana, reporte <=15 lineas, una sola ronda de verificacion", "concept", "§7",
    rationale="El objetivo es cumplir el 100 % del checklist con el menor gasto de tokens: se recorta exploracion y repeticion, nunca alcance visual ni preservacion de reglas.")
r_alc = node(PA, "alcance y fuera alcance", "Alcance y fuera de alcance del rediseno de frontend", "concept", "§3")
r_check = node(PA, "checklist cumplimiento", "Checklist de cumplimiento y pruebas de aceptacion obligatorias", "concept", "§5")
for x in (r_meta, r_efic, r_alc, r_check):
    edge(r_arr, x, "references", "EXTRACTED", 1.0, PA)
edge(r_arr, a_aud, "cites", "EXTRACTED", 1.0, PA)
edge(r_arr, a_taps, "cites", "EXTRACTED", 1.0, PA, "§4")
edge(r_arr, a_4tabs, "cites", "EXTRACTED", 1.0, PA, "§1")
edge(r_arr, m_marca, "cites", "EXTRACTED", 1.0, PA, "§2")
edge(r_arr, a_store, "cites", "EXTRACTED", 1.0, PA)

# ============ 5. REFERENCIA DE PRUEBA 1 ============
RA = "docs/referencia-prueba1/arquitectura.md"
x_arq = node(RA, "arquitectura prueba1", "Arquitectura de PRUEBA 1 (kiosko + api + design-system)", "document")
x_adapt = node(RA, "contrato adaptador", "Contrato del adaptador de integracion (mock honesto desde el dia uno)", "concept",
    rationale="Tres funciones de una sola responsabilidad con el mismo shape del sistema interno real; nadie mas llama al sistema interno ni a su mock.")
edge(x_arq, x_adapt, "references", "EXTRACTED", 1.0, RA)
edge(x_adapt, a_adapt, "semantically_similar_to", "INFERRED", 0.95, RA)
edge(x_arq, a_endpoints, "references", "EXTRACTED", 1.0, RA)
edge(x_arq, a_modelo, "references", "EXTRACTED", 1.0, RA)

RF = "docs/referencia-prueba1/fuentes-de-datos-externas.md"
x_fte = node(RF, "fuentes datos externas", "Fuentes de datos externas no versionadas", "document")
x_bd = node(RF, "procesos de bd", "Carpeta local PROCESOS DE BD con las tablas ya limpias del ERP", "concept",
    rationale="La ruta de origen es local a un solo equipo: si mas de una persona necesita regenerar reportes, esa carpeta debe moverse a un lugar compartido antes de depender de ella.")
x_fotos = node(RF, "fotos reales producto", "Fotos reales de producto emparejadas por modelo_base", "concept",
    rationale="El nombre de archivo contiene el modelo_base, asi que el emparejamiento no necesita un mapeo aparte; las ~800 MB nunca se copian al repo, se sirven por FOTOS_REALES_DIR.")
edge(x_fte, x_bd, "references", "EXTRACTED", 1.0, RF)
edge(x_fte, x_fotos, "references", "EXTRACTED", 1.0, RF)
edge(x_bd, d_dic, "references", "EXTRACTED", 1.0, RF)
edge(x_bd, d_dic2, "references", "EXTRACTED", 1.0, RF)
edge(x_bd, m_erp, "references", "EXTRACTED", 1.0, RF)
edge(x_fte, m_priv, "conceptually_related_to", "EXTRACTED", 1.0, RF)

RE = "docs/referencia-prueba1/economia-tokens.md"
x_eco = node(RE, "economia tokens", "Economia de tokens: prioridad de ejecucion #1", "document",
    rationale="Diego la marco por encima de cualquier tarea de producto, con patrones de desperdicio concretos documentados para que la regla no dependa de repetirse en cada mensaje.")
edge(x_eco, a_p0, "semantically_similar_to", "INFERRED", 0.95, RE)
edge(x_eco, r_efic, "semantically_similar_to", "INFERRED", 0.95, RE)

RC = "docs/referencia-prueba1/checklist-lanzamiento.md"
x_chk = node(RC, "checklist lanzamiento", "Checklist de salida (Definition of Done) y de produccion", "document")
edge(x_chk, r_check, "semantically_similar_to", "INFERRED", 0.85, RC)
edge(x_chk, a_seg, "references", "EXTRACTED", 1.0, RC)

RL = "docs/referencia-prueba1/lecciones-aprendidas.md"
x_lec = node(RL, "lecciones aprendidas", "Lecciones aprendidas del intento anterior (placeholder declarado)", "document",
    rationale="El archivo esta explicitamente vacio y marcado como pendiente: el historial del intento anterior no estaba disponible y no se fabrico contenido para llenarlo.")
edge(x_lec, m_huecos, "conceptually_related_to", "INFERRED", 0.85, RL)

RM = "docs/referencia-prueba1/00-master-prompt.md"
x_mp = node(RM, "master prompt prueba1", "Master prompt de PRUEBA 1 (secciones B.1-B.8)", "document")
edge(x_mp, x_arq, "references", "EXTRACTED", 1.0, RM)
edge(x_mp, x_chk, "references", "EXTRACTED", 1.0, RM)
edge(x_mp, x_lec, "references", "EXTRACTED", 1.0, RM)
edge(x_mp, a_concep, "references", "EXTRACTED", 1.0, RM)
edge(x_mp, a_etapas, "references", "EXTRACTED", 1.0, RM)

RG = "docs/referencia-prueba1/GRAPH_REPORT-prueba1.md"
x_gr = node(RG, "graph report prueba1", "Reporte del grafo de conocimiento de PRUEBA 1", "document")
edge(x_gr, x_mp, "references", "EXTRACTED", 1.0, RG)
edge(x_gr, a_aud, "references", "INFERRED", 0.85, RG)

# ============ 6. GOBIERNO DEL PROYECTO ============
CL = "CLAUDE.md"
g_claude = node(CL, "claude md", "CLAUDE.md: contexto operativo y reglas duras del proyecto", "document")
g_fuentes = node(CL, "jerarquia fuentes verdad", "Jerarquia de fuentes de verdad del proyecto", "concept",
    rationale="Orden explicito para que un agente no re-investigue: master de datos, prompt maestro, estructura inicial, auditoria, prompt de arranque, referencia de PRUEBA 1 y por ultimo el grafo.")
g_reglas = node(CL, "reglas duras", "Reglas duras: cero rastro de terceros, no inventar datos, placeholder honesto, 6 taps intocables, IVA variable, precio por talla, montos en servidor, PII fuera del repo", "concept")
edge(g_claude, g_fuentes, "references", "EXTRACTED", 1.0, CL)
edge(g_claude, g_reglas, "references", "EXTRACTED", 1.0, CL)
for x in (m_master, p_maestro, e_estr, a_aud, r_arr):
    edge(g_fuentes, x, "references", "EXTRACTED", 1.0, CL)
edge(g_reglas, a_taps, "references", "EXTRACTED", 1.0, CL)
edge(g_reglas, m_iva, "references", "EXTRACTED", 1.0, CL)
edge(g_reglas, m_precio, "references", "EXTRACTED", 1.0, CL)
edge(g_reglas, m_priv, "references", "EXTRACTED", 1.0, CL)
edge(g_reglas, m_huecos, "references", "EXTRACTED", 1.0, CL)
edge(g_claude, x_eco, "references", "EXTRACTED", 1.0, CL)

RD = "README.md"
g_readme = node(RD, "readme", "README: stack, estructura y arranque local", "document")
edge(g_readme, g_claude, "references", "INFERRED", 0.95, RD)
edge(g_readme, m_master, "references", "EXTRACTED", 1.0, RD)
edge(g_readme, m_marca, "references", "EXTRACTED", 1.0, RD)

# ============ 7. IMAGENES Y CATALOGO DEMO DEL BORRADOR ============
imgs = [
 ("src/assets/camisa-industrial.jpg", "camisa industrial", "Foto de producto: camisa industrial manga larga"),
 ("src/assets/filipina-chef.jpg", "filipina chef", "Foto de producto: filipina de chef"),
 ("src/assets/bata-medica.jpg", "bata medica", "Foto de producto: bata medica"),
 ("src/assets/pantalon-cargo.jpg", "pantalon cargo", "Foto de producto: pantalon cargo de trabajo"),
]
img_ids = []
for rel, ent, lab in imgs:
    img_ids.append(node(rel, ent, lab, "image"))

CAT = "src/lib/catalogo.ts"
b_demo = node(CAT, "catalogo demo inventado", "Catalogo de demostracion con datos inventados en el borrador", "rationale",
    rationale="El borrador trae 8 productos, 8 logos, 4 posiciones, 3 tamanos y 3 sucursales ficticios, y cifras que contradicen las reales: CARGO_DIGITALIZACION 180 vs 160, CARGO_EXPRESS 250 vs 140, tamanos a 25/40/65 vs el rango real 24.14-2499.14, y 3 sucursales vs 102. Debe reemplazarse por los datos de datos-reales/ antes de cualquier uso real.")
b_reuse = node(CAT, "fotos reutilizadas", "Cuatro fotos cubren ocho productos, marcadas con fotoGenerica", "concept",
    rationale="Es el placeholder honesto del borrador: PLY-EMP-05, CHA-SEG-06 y MAN-COC-07 reutilizan una foto ajena y lo declaran en el dato, no en silencio.")
for i in img_ids:
    edge(b_reuse, i, "references", "EXTRACTED", 1.0, CAT)
edge(b_demo, b_reuse, "references", "EXTRACTED", 1.0, CAT)
edge(b_demo, m_master, "conceptually_related_to", "INFERRED", 0.95, CAT)
edge(b_demo, m_cargos, "references", "EXTRACTED", 1.0, CAT)
edge(b_demo, m_suc, "references", "EXTRACTED", 1.0, CAT)
edge(b_demo, m_tam, "references", "EXTRACTED", 1.0, CAT)
edge(b_demo, m_precio, "conceptually_related_to", "INFERRED", 0.95, CAT)
edge(b_reuse, a_concep, "semantically_similar_to", "INFERRED", 0.85, CAT)
hyper("brecha_datos_borrador", "Brecha entre el catalogo demo del borrador y los datos reales",
      [b_demo, m_master, m_cargos, m_suc, m_tam], "participate_in", "INFERRED", 0.95, CAT)

RB = "public/robots.txt"
node(RB, "robots", "robots.txt del sitio", "document")

out = {"nodes": N, "edges": E, "hyperedges": H, "input_tokens": 0, "output_tokens": 0}
Path("graphify-out/.graphify_chunk_01.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
print("semantic: %d nodes, %d edges, %d hyperedges" % (len(N), len(E), len(H)))
ids = [n["id"] for n in N]
assert len(ids) == len(set(ids)), "IDs duplicados"
endpoints = {e["source"] for e in E} | {e["target"] for e in E}
print("edge endpoints no declarados:", sorted(endpoints - set(ids)) or "ninguno")
