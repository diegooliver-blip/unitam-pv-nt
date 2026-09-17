# Biblioteca de referencia de Claude Code

Instalado el 2026-09-09. Los repos clonados viven **fuera del proyecto**, en
`C:\Users\SISTEMAS 11\Documents\referencias-claude\`, para poder minarlos sin
inflar este repositorio ni el contexto de cada sesión.

## Qué se instaló de verdad y qué solo se clonó

| Repo                                                                                                  |          Tamaño | Tratamiento                                                           |
| ----------------------------------------------------------------------------------------------------- | --------------: | --------------------------------------------------------------------- |
| [anthropics/skills](https://github.com/anthropics/skills)                                             |           16 MB | **Instalado**: las 19 skills oficiales copiadas a `~/.claude/skills/` |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)       |           30 MB | **Instalado como plugin** v2.13.0, 7 skills de diseño                 |
| [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers)                       |          2.3 MB | **Instalado**: 6 servidores configurados en `.mcp.json`               |
| [makenotion/notion-mcp-server](https://github.com/makenotion/notion-mcp-server)                       |          3.2 MB | **Instalado**: configurado en `.mcp.json` (falta `NOTION_TOKEN`)      |
| [wshobson/agents](https://github.com/wshobson/agents)                                                 |  14 MB · 767 md | Clonado para minar                                                    |
| [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) | 2.2 MB · 176 md | Clonado para minar                                                    |
| [contains-studio/agents](https://github.com/contains-studio/agents)                                   |  602 KB · 38 md | Clonado para minar                                                    |
| [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code)               |          5.6 MB | Índice curado, para descubrir                                         |
| [punkpeye/awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers)                       |          3.4 MB | Índice curado, para descubrir                                         |

## Por qué no se instalaron los ~980 agentes

`wshobson/agents` (767), `VoltAgent` (176) y `contains-studio` (38) suman casi
mil agentes en inglés. Instalarlos en bloque tiene dos costos reales:

1. **Contexto.** La descripción de cada agente y cada skill se carga en cada
   sesión para que el modelo sepa qué existe. Mil descripciones desplazan al
   trabajo de verdad.
2. **Disparo equivocado.** Con mil agentes compitiendo, el que gana rara vez es
   el que corresponde al problema. Menos agentes bien escritos aciertan más.

Es además lo que dice el propio encargo: de esos tres repos se **mina y se
reescribe** en español con las reglas de UNITAM, no se instala directo.

## Cómo minarlos

```sh
# Buscar un patrón de agente por tema
grep -ril "inventory\|erp\|design-review" \
  "C:/Users/SISTEMAS 11/Documents/referencias-claude/wshobson-agents"

# Ver la estructura de un agente concreto
cat "C:/Users/SISTEMAS 11/Documents/referencias-claude/contains-studio-agents/<archivo>.md"
```

Cuando un patrón sirva, se reescribe en `.claude/agents/` de este proyecto, en
español, con las reglas de `CLAUDE.md` y las fuentes de verdad de
`datos-reales/`.

## Skills oficiales instaladas

`academy-guide` · `algorithmic-art` · `brand-guidelines` · `canvas-design` ·
`claude-api` · `discernment-nudge` · `doc-coauthoring` · **`docx`** ·
`frontend-design` · `internal-comms` · **`mcp-builder`** · **`pdf`** ·
**`pptx`** · `skill-creator` · `slack-gif-creator` · `theme-factory` ·
**`webapp-testing`** · `web-artifacts-builder` · **`xlsx`**

Las marcadas son las que este proyecto va a usar de inmediato: `xlsx` para los
Excel reales de logotipos y posiciones, `pdf` para el catálogo 2026,
`docx`/`pptx` para entregables, `webapp-testing` para probar el flujo de cuatro
pasos y `mcp-builder` si hay que construir el adaptador al sistema interno.

## Plugin de diseño: ui-ux-pro-max

Instalado con el gestor de plugins, no copiado a mano, para que se pueda
actualizar solo:

```sh
claude plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill
```

Trae siete skills: `ui-ux-pro-max`, `ui-styling`, `design`, `design-system`,
`brand`, `banner-design` y `slides`. Adentro llevan bases consultables de 79
estilos, 192 paletas, 74 pares tipográficos, 25 tipos de gráfica y guías por
stack (React, Next.js, Tailwind y shadcn/ui, entre otras).

**Cuidado con la marca.** Estas skills proponen paletas y tipografías. En este
proyecto los tokens de marca no se discuten: navy `#081d3e`, azure `#1979c3`,
Montserrat y Playfair Display salieron de leer unitam.com en vivo. Usa el
plugin para composición, jerarquía, espaciado y patrones de UI — nunca para
cambiar la paleta.

## Servidores MCP configurados

En `.mcp.json` del proyecto:

| Servidor             | Para qué                                                                       |
| -------------------- | ------------------------------------------------------------------------------ |
| `filesystem`         | Acceso acotado a este repo, a la biblioteca de referencia y a `PROCESOS DE BD` |
| `git`                | Historial y diffs de este repositorio                                          |
| `memory`             | Grafo de conocimiento persistente entre sesiones                               |
| `sequentialthinking` | Razonamiento por pasos en problemas largos                                     |
| `fetch`              | Traer y convertir páginas web                                                  |
| `time`               | Fecha y hora en `America/Mexico_City`                                          |
| `notion`             | Notion vía `@notionhq/notion-mcp-server`                                       |

**Pendiente:** `notion` necesita `NOTION_TOKEN` en el entorno. Se saca de una
integración interna de Notion y se exporta antes de abrir Claude Code. Sin él,
ese servidor no arranca y los demás siguen funcionando.

Los servidores de `uvx` (`git`, `fetch`, `time`) requieren `uv`, que ya está
instalado en este equipo.
