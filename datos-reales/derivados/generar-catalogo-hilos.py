# -*- coding: utf-8 -*-
"""Genera datos-reales/negocio/colores-hilo.json desde la carta IRIS.

La carta de color fisica de UNITAM, transcrita por Diego el 2026-09-15 a partir
de fotos. Aqui se guarda la transcripcion EN BRUTO y el script arma el archivo
de negocio, para que cualquiera pueda volver a verificar una fila contra la
carta sin leer JSON.

LO QUE ESTE SCRIPT NO HACE: inventar el valor de color. La carta trae la
referencia Pantone impresa, no un RGB, y convertir Pantone a RGB de memoria
seria exactamente el tipo de relleno plausible que este proyecto prohibe.
`valorColor` se queda en null y el sistema lo dice.

    python datos-reales/derivados/generar-catalogo-hilos.py
"""

import io
import json
import os

# posicionCarta | clave IRIS | nombre comercial | Pantone   ("-" = (HI) ORIGINAL, sin Pantone)
DATOS = """
1A|1243|SOFT PINK|698 C
1B|1244|LIGHT PINK|706 C
1C|1000|SPECIAL PINK|509 C
1D|1290|OFF PINK|1895 C
1E|1002|BEDTIME PINK|1895 C
1F|1372|PINK|1905
1G|1242|ROSE PINK|210 C
1H|1004|MEDIUM ROSE|189 C
1I|1348|CHERUB ROSE|177 C
1J|1005|SOFT TAN|729 C
1K|1007|LT. WICKER|722 C
1L|1174|BAMBOO|472 C
1M|1256|TAWNY PORT|1555 C
1N|1176|MED FLESH|169 C
1O|1202|MELON|1635 C
1P|1203|PINK MARBEL|7523 C
1Q|1205|MAUVE PINK|694 C
1R|1388|SOFT OPAL|474 C
1S|1209|MELLO MELON|714 C
1T|1358|FLESH PINK|7513 C
1U|1206|FLESH|162 C
1V|1386|ECRU|4685 C
2A|1207|TAUPE|4675 C
2B|1364|PINK MELON|488 C
2C|1246|DUSTY GRAPE|480 C
2D|1360|GRAPE|7521 C
2E|1006|CARNATION|177 C
2F|1009|PASTEL SALMON|701 C
2G|1350|PINK MAGIC|7433 C
2H|1008|PINK JUBALEE|190 C
2I|1014|WATER MELON|711 C
2J|1013|CHERISE|199 C
2K|1368|HORIZON PINK|212 C
2L|1362|WILD CHERRY|MAGENTA C
2M|1010|AZALEA|225 C
2N|1012|BRIGHT AZALEA|226 C
2O|1356|GARNET ROSE|676 C
2P|1015|CHERRY STONE|221 C
2Q|1017|CHERRY|207 C
2R|1016|FLAME RED|-
2S|1308|BRICK RED|729 C
2T|1190|RED|485 C
2U|1018|FOXY RED|-
2V|1259|MILITARY RED|179 C
3A|1023|RADIANT RED|200 C
3B|1019|JOCKEY RED|193 C
3C|1020|CANDY APPLE RED|1945 C
3D|1021|BURGANDY|202 C
3E|1366|DEEP GARNET|181 C
3F|1022|WINE|208 C
3G|1024|PLUM|511 C
3H|1025|MAROON|-
3I|1310|DEEP MAROON|484 C
3J|1258|SOFT BABY BLUE|545 C
3K|1286|SKY BLUE|291 C
3L|1026|BABY BLUE 1|277 C
3M|1029|BABY BLUE 2|277 C
3N|1027|SPECIAL BLUE|292 C
3O|1028|PARIS BLUE|2708 C
3P|1287|MISTY BLUE|-
3Q|1288|GLACIER BLUE|659 C
3R|1030|CHINA BLUE|284 C
3S|1032|ASIAN BLUE|279 C
3T|1034|BLUE GRANITE|647 C
3U|1036|FLIPPER BLUE|660 C
3V|1038|BLUE|661 C
4A|1040|SAPPHIRE|287 C
4B|1044|ROYAL|662 C
4C|1316|DYNASTY BLUE|2747 C
4D|1045|BLUE NAUTICA|2768 C
4E|1046|BLUE RIBBON|2757 C
4F|1047|NAVY|655 C
4G|1240|BLUE FAVORITE|653 C
4H|1241|CASINO ROYALE|280 C
4I|1043|GEM BLUE|2955 C
4J|1042|IMPERIAL BLUE|647 C
4K|1041|ROCK BLUE|5415 C
4L|1033|SLATE BLUE|646 C
4M|1328|PERSIAN BLUE|7462 C
4N|1329|BALTIC BLUE|2945 C
4O|1225|AQUA|7468 C
4P|1228|GREY AQUA|549 C
4Q|1229|DARK TEAL|303 C
4R|1227|TEAL|7470 C
4S|1226|LIGHT BLUE|317 C
4T|1294|MINTY|324 C
4U|1293|MINT JULEP|324 C
4V|1048|MINT BLUE|324 C
5A|1049|TEAL ICE|319 C
5B|1338|LT. SALT WATER GREEN|5493 C
5C|1210|FOUNTAIN BLUE|297 C
5D|1398|NAVAJO TEAL|305 C
5E|1211|POWDER BLUE|636 C
5F|1050|SMURF|305 C
5G|1051|TWISTER BLUE|633 C
5H|1052|BAMBINO BLUE|298 C
5I|1053|CALIFORNIA BLUE|7461 C
5J|1054|ANGELIC BLUE|292 C
5K|1055|PEACOOK|302 C
5L|1057|LAVENDAR|2567 C
5M|1056|LILAC|257 C
5N|1065|MILD PURPLE|667 C
5O|1064|PLUM|258 C
5P|1082?|PASSION BERRY|2405 C
5Q|1061|SOFT LAVENDAR|2717 C
5R|1204|TULIP|2716 C
5S|1058|TULIP PETAL|2716 C
5T|1059|TULIP LAVENDER|271 C
5U|1396|SOFT PURPLE|2705 C
5V|1186|PURPLE|2725 C
6A|1068|PURPLE ACCENT|268 C
6B|1070|PURPLE MAZE|273 C
6C|1066|GRAPE|2593 C
6D|1232|MAY NIGHTS|269 C
6E|1230|MIDNIGHT GRAPE|518 C
6F|1262|VALLEY GREEN|359 C
6G|1263|EASY GREEN|368 C
6H|1264|ERIN GREEN|368 C
6I|1076|EMERALD GREEN|362 C
6J|1077|KELLY GREEN|356 C
6K|1312|GARDEN GREEN|347 C
6L|1322|DARK GREEN|349 C
6M|1080|XMAS GREEN|348 C
6N|1078|GREEN|361 C
6O|1270|MEDIUM TURQUOISE|326 C
6P|1182|OCEANIC GREEN|3145 C
6Q|1272|AQUAMARINE BLUE|3155 C
6R|1085|LT. AQUAMARINE BLUE|3155 C
6S|1084|ANOTHER AQUA|633 C
6T|1083|FERN|327 C
6U|1082|PEPPERMINT|3282 C
6V|1266|AQUA MINT|348 C
7A|1284|TOPAZ|3262 C
7B|1282|SPECIAL TOPAZ|3268 C
7C|1283|SPECIAL BLUE|561 C
7D|1180|BLUE MOSS|5555 C
7E|1179|WILLOW GREEN|5555 C
7F|1224|WILLOW|5783 C
7G|1223|GREY GREEN|442 C
7H|1260|SOFT GREEN|366 C
7I|1261|LETTUCE|359 C
7J|1178|MINT|564 C
7K|1336|NILE GREEN|346 C
7L|1394|GOLDEN GREEN|5757 C
7M|1317|SPLIT PEA|577 C
7N|1318|GRASS GREEN YELLOW|374 C
7O|1319|BRIGHT GREEN|367 C
7P|1072|LIME GREEN|382 C
7Q|1073|EVERGREEN|385 C
7R|1086|WINTER GREEN|384 C
7S|1091|PEWTER GREEN|5777 C
7T|1089|MEADOW GREEN|377 C
7U|1087|PALMETTO GREEN|575 C
7V|1088|GRASS GREEN|363 C
8A|1090|DARK PINE GREEN|371 C
8B|1370|DESIGNER GREEN|105 C
8C|1220|ARMY GREEN|581 C
8D|1092|FOREST GREEN|357 C
8E|1237|CHEVRON GREEN|7498 C
8F|1235|WOOL BLANKET|5747 C
8G|1238|OLIVE DRAB|5743 C
8H|1392|DARK ARMY GREEN|-
8I|1239|IVY|627 C
8J|1196|DARK FOREST TEAL|343 C
8K|1215|CAMP GREEN|554 C
8L|1216|DARK TEAL GREEN|567 C
8M|1236|TURKISH GREEN|553 C
8N|1278|METROPOLITAN|446 C
8O|1197|MIDNIGHT TEAL|5467 C
8P|1198|DARK LAGOON|5467 C
8Q|1354|ROYAL GREEN|316 C
8R|1267|IVORY|9180 C
8S|1268|LT. TAN|155 C
8T|1269|CAMEL|7502 C
8U|1143|BEIGE|726 C
8V|1170|IVORY COAST|9180 C
9A|1171|TAN|7508 C
9B|1173|WICKER|7509 C
9C|1276|BAMBOO|156 C
9D|1214|EGGSHELL|9140 C
9E|1093|CUSTARD CREME|1205 C
9F|1094|MAIZE|1345 C
9G|1096|STRAW|601 C
9H|1292|LEMON|100 C
9I|1098|LEMON CRUSH|101 C
9J|1314|CRAYON YELLOW|129 C
9K|1100|YELLOW HAIR|107 C
9L|1102|REAL YELLOW|YELLOW C
9M|1103|MACHINE GOLD|611 C
9N|1346|TURNIP|612 C
9O|1104|DAFFODIL|108 C
9P|1106|SUN FLOWER|108 C
9Q|1107|GOLDENROD|116 C
9R|1108|CANARY YELLOW|109 C
9S|1334|POOH|123 C
9T|1332|POLLEN|124 C
9U|1110|GOLDEN NECTAR|1235 C
9V|1320|GOLD STAR|135 C
10A|1321|FASHION GLOW|134 C
10B|1250|ORANGE MIST|137 C
10C|1326|ORANGE RUST|1575 C
10D|1112|ORANGE PEEL|1495 C
10E|1113|ALMOND|7413 C
10F|1116|POPPI SEED|1505 C
10G|1117|RUST|1595 C
10H|1118|WARM RED|WARM RED C
10I|1122|ORANGEADE|179 C
10J|1330|BURNT ORANGE|173 C
10K|1331|DARK RUST|484 C
10L|1254|INTENSE WARM RED|WARM RED C
10M|1119|ORANGE|ORANGE 021 C
10N|1255|DARK TEXAS ORANGE|165 C
10O|1257|BRIGHT ORANGE|805 C
10P|1124|GINGER SPICE|1245 C
10Q|1128|SUGAR CANE|142 C
10R|1275|GULDENS|457 C
10S|1300|GOLDEN BASKET|1245 C
10T|1130|COPPER|143 C
10U|1324|GOLD SILK|146 C
10V|1200|CRYSTAL GOLD|139 C
11A|1274|GOLDEN POND|139 C
11B|1134|AUTUMN GOLD|618 C
11C|1136|AUTUMN GREEN|1255 C
11D|1208|WARM GRAY 2|WARM GRAY 2 C
11E|1138|LT. PISTACHIO|453 C
11F|1374|GREY TAN|-
11G|1140|BOSTON BEIGE|466 C
11H|1141|SHREDDED WHEAT|727 C
11I|1172|TAUPE|465 C
11J|1137|BRITNEY TAUPE|4515 C
11K|1139|EXOTIC GOLD|-
11L|1248|WHEATINA|128 C
11M|1142|LONDON TAUPE|4665 C
11N|1390|HI TAUPE|-
11O|1378|DECK RUST|-
11P|1144|HAZELNUT|153 C
11Q|1187|BRONZE|724 C
11R|1189|RED RUST|1605 C
11S|1188|?|1615 C
11T|1380|BROWNSTONE|175 C
11U|1234|CHOCOLATE SYRUP|181 C
11V|1304|MED. TAUPE|5185 C
12A|1147|SOFT CHOCOLATE|BLACK 5 C
12B|1352|COFFEE BEAN|4695 C
12C|1145|?|-
12D|1305|DARK HERSHEY|476 C
12E|1309|HAZELNUT ROAST|731 C
12F|1307|COCOA|4635 C
12G|1306|AMBER|4725 C
12H|1297|SANDSTONE|7504 C
12I|1295|SANDLEWOOD|462 C
12J|1296|COFFEE TEAK|465 C
12K|1376|BROWN CRYSTAL|-
12L|1146|BROWN HERRING|1405 C
12M|1298|BROWN|462 C
12N|1148|DARK BROWN|411 C
12O|1150|EXPRESSO DARK|BLACK 5 C
12P|1152|BLACK|-
12Q|1194|MOHOGANY|5395 C
12R|1302|LT. ASH|534 C
12S|1303|LT. NAVY|2767 C
12T|1192|GRANITE GREY|652 C
12U|1193|BLACK CHROME|7545 C
12V|1280|GUNMETAL|431 C
13A|1251|CHARCOAL|BLACK 7 C
13B|1245|OLD SKY|405 C
13C|1249|AGED GREY|5285 C
13D|1247|MAUVE|5185 C
13E|1384|LT. MAUVE|5205 C
13F|1252|SATELLITE GREY|5295 C
13G|1253|GREY HORIZON|437 C
13H|1218|MEDIUM COOL GREY|COOL GRAY 9 C
13I|1219|PLATINUM|432 C
13J|1153|BLUE GREY|446 C
13K|1154|CONFEDERATE GREY|5497 C
13L|1155|CARBON GREY|7544 C
13M|1156|GREY SKY|COOL GRAY 6 C
13N|1157|PEARL GREY|429 C
13O|1382|SUNSET GREY|665 C
13P|1222|GREY METAL|443 C
13Q|1158|STERLING|428 C
13R|1159|STAINLESS STEEL|COOL GRAY 5 C
13S|1212|SEBRING SILVER|5455 C
13T|1160|WHITE|9043 C
13U|1327|MELAIZE|164 C
13V|1111|HOT MELAIZE|1635 C
14A|1162|HOT NECTAR|810 C
14B|1163|SUNBURST|810 C
14C|1340|LAZAR|7408 C
14D|1164|NEON ORANGE|805 C
14E|1165|SOFT MELON|1355 C
14F|1166|NEON YELLOW|380 C
14G|1167|NEON GREEN|7488 C
14H|1342|NEON LIME|372 C
14I|1343|VERY BRIGHT YELLOW|809 C
14J|1344|HOT PASSION|1788 C
14K|1168|NEON RED|812 C
14L|1011|NEON PINK|184 C
14M|1169|NEON BERRY|206 C
14N|?|GOLD|7407 C
14O|?|SILVER|9083 C
"""

# GULDEN'S lleva apostrofo en la carta; se escribe sin el en la tabla de arriba
# para no pelear con el shell, y se restituye aqui.
NOMBRE_LITERAL = {"10R": "GULDEN'S"}

NO_DISPONIBLES = {"3O", "7U", "8H", "10S"}
ILEGIBLES = {"11S": "nombre", "12C": "nombre", "14N": "clave", "14O": "clave"}
NOTA_HI = "La carta dice '(HI) ORIGINAL': color propio de IRIS, sin Pantone impreso"
NOTA_NO = "Marcado a mano con 'NO' y tachado en la carta fisica"

hilos = []
for linea in DATOS.strip().split("\n"):
    pos, clave, nombre, pantone = linea.split("|")
    nombre = NOMBRE_LITERAL.get(pos, nombre)
    sin_pantone = pantone == "-"
    h = {
        "posicionCarta": pos,
        "clave": clave,
        "nombre": nombre,
        "pantone": None if sin_pantone else pantone,
        "valorColor": None,
        "origenColor": "sin_equivalente_pantone" if sin_pantone else "pantone_impreso",
        "disponible": pos not in NO_DISPONIBLES,
        "revisionHumana": "obligatoria_ilegible" if pos in ILEGIBLES else "pendiente",
    }
    notas = []
    if sin_pantone:
        notas.append(NOTA_HI)
    if pos in NO_DISPONIBLES:
        notas.append(NOTA_NO)
    if notas:
        h["notaCarta"] = " - ".join(notas)
    hilos.append(h)

por_clave = {}
for h in hilos:
    por_clave.setdefault(h["clave"], []).append(h["posicionCarta"])
duplicadas = {k: v for k, v in por_clave.items() if len(v) > 1 and k != "?"}

doc = {
    "origen": "Carta de color fisica IRIS Poliseda / IRIS Ultrabrite Polyester de UNITAM. Transcripcion de fotos enviadas por Diego, 2026-09-15. Generado por datos-reales/derivados/generar-catalogo-hilos.py",
    "estado": "PARCIAL",
    "fecha": "2026-09-15",
    "catalogo": "IRIS Poliseda / IRIS Ultrabrite Polyester",
    "pregunta": "El valor de color (RGB) de cada hilo. La carta trae Pantone, no RGB.",
    "nota": "La carta indica: 'WHEN PLACING ORDERS, PLEASE USE IRIS POLYESTER COLOR NUMBERS' - la clave IRIS es la clave de pedido, y coincide con cve_color de pvcatcolor en el ERP.",
    "confirmacion": "Las dos claves del caso real de proceso-02 estan en esta carta y encajan: 1018 = FOXY RED y 1254 = INTENSE WARM RED. El ERP propuso 1254 (un rojo calido que se lee anaranjado) donde iba 1018. El catalogo de hilos del ERP ES este catalogo IRIS.",
    "esquema": {
        "posicionCarta": "columna y renglon en la carta fisica, para poder volver a verificarlo",
        "clave": "REAL - numero IRIS impreso, es la clave de pedido y el cve_color del ERP",
        "nombre": "REAL - nombre comercial impreso",
        "pantone": "REAL - referencia Pantone impresa; null cuando la carta dice (HI) ORIGINAL",
        "valorColor": "PENDIENTE - el RGB del hilo. NO se deriva del Pantone: ver porQueNoSeDerivaElColor",
        "origenColor": "de donde saldria el color: pantone_impreso | sin_equivalente_pantone",
        "disponible": "PRELIMINAR - de marcas manuscritas en la carta; confirmar con bordado",
        "revisionHumana": "pendiente | obligatoria_ilegible",
    },
    "porQueNoSeDerivaElColor": "Convertir Pantone a RGB de memoria seria inventar el dato: la tabla oficial es propietaria, y ademas el color de un hilo de poliester no es el de una tinta impresa. Sin RGB el emparejamiento AUTOMATICO no puede correr sobre este catalogo; la busqueda y la asignacion MANUAL si, y con las 301 claves reales. Ver pendiente #19.",
    "comoSeCompleta": [
        "1. pvcatcolor del ERP ya tiene una columna rgb: una consulta la trae y cierra esto de golpe (datos-reales/importar/README.md seccion 1)",
        "2. Si UNITAM tiene el libro o el software Pantone con licencia, de ahi salen los sRGB oficiales",
        "3. Los 12 colores (HI) ORIGINAL no tienen Pantone y solo pueden salir de pvcatcolor o de medir el hilo",
    ],
    "totales": {
        "colores": len(hilos),
        "conPantone": sum(1 for h in hilos if h["pantone"]),
        "sinPantone_HI_ORIGINAL": sum(1 for h in hilos if not h["pantone"]),
        "marcadosNoDisponibles": sum(1 for h in hilos if not h["disponible"]),
        "requierenRevisionIlegible": sum(
            1 for h in hilos if h["revisionHumana"] == "obligatoria_ilegible"
        ),
        "conValorColorCargado": sum(1 for h in hilos if h["valorColor"]),
    },
    "incidencias": [
        {
            "tipo": "clave_duplicada",
            "detalle": "La clave 1082 aparece en 5P (PASSION BERRY, Pantone 2405 C) y en 6U (PEPPERMINT, Pantone 3282 C). Son colores muy distintos, asi que una de las dos lecturas esta mal. Por la secuencia de la columna 5 (1061, 1058...) 5P podria ser 1062. VERIFICAR CONTRA LA CARTA FISICA. Mientras tanto 5P se guarda como '1082?' y no se puede elegir.",
            "afecta": ["5P", "6U"],
        },
        {
            "tipo": "nombre_ilegible",
            "detalle": "Nombre tapado por marcatextos en la foto.",
            "afecta": ["11S", "12C"],
        },
        {
            "tipo": "clave_ilegible",
            "detalle": "No se alcanza a leer la clave IRIS en la foto (hilos metalicos, posiblemente Art. 825/826 Carton Cone Silver/Gold).",
            "afecta": ["14N", "14O"],
        },
        {
            "tipo": "pantone_sin_sufijo",
            "detalle": "La carta imprime '1905' sin la C final; puede ser recorte de la foto.",
            "afecta": ["1F"],
        },
    ],
    "limite": {
        "maxPorLogotipo": 12,
        "fuente": "Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:46 MAX_HILOS",
        "nota": "Implementado y probado en src/lib/limites-logo.ts; muerde aunque el catalogo este vacio.",
    },
    "busqueda": {
        "estado": "REAL",
        "regla": "Un solo termino busca a la vez en clave y en nombre, por contencion, y ordena por nombre y luego por clave.",
        "sql": "select cve_color, color, rgb, activo from pvcatcolor where (cve_color like @cadterm) or (color like @cadterm) order by color, cve_color",
        "evidencia": "BD/Stored Procedures/Spu_SolLogObtieneColoresHilo.sql",
    },
    "emparejamientoAutomatico": {
        "estado": "IMPLEMENTADO, SIN DATOS",
        "algoritmo": "Distancia euclidiana en RGB crudo contra todo el catalogo (ColorHilo.FindClosestColorByRGB del ERP); la confianza se mide aparte en Lab.",
        "evidencia": "Unitam.Utils/ColorDetector/Models/ColorHilo.cs; replicado en src/lib/logo-compilador.ts",
        "bloqueadoPor": "valorColor en null en los 301 hilos. Sin RGB no hay nada que comparar.",
    },
    "comoGuardaElErpLosHilosDeUnLogotipo": {
        "estado": "REAL",
        "tabla": "pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)",
        "forma": "Una LISTA NUMERADA de hilos por logotipo, del 1 al 12.",
        "evidencia": "BD/Stored Procedures/Spu_SolLogInsertaHilos.sql",
        "hallazgoCritico": "El ERP NO guarda a que parte del dibujo va cada hilo. El mapa por area es funcionalidad nueva (R50, R51).",
    },
    "duplicadasDetectadas": duplicadas,
    "colores": hilos,
}

destino = os.path.join("datos-reales", "negocio", "colores-hilo.json")
io.open(destino, "w", encoding="utf-8").write(
    json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
)

print("hilos:", len(hilos))
print("con Pantone:", doc["totales"]["conPantone"])
print("(HI) ORIGINAL sin Pantone:", doc["totales"]["sinPantone_HI_ORIGINAL"])
print("no disponibles:", doc["totales"]["marcadosNoDisponibles"])
print("ilegibles:", doc["totales"]["requierenRevisionIlegible"])
print("con valorColor:", doc["totales"]["conValorColorCargado"])
print("claves duplicadas:", duplicadas)
print("escrito:", destino)
