# DXF export format

The DXF file is written by `sketch/dxf-export.js` and saved by `SK.dxf.toBytes`. It is AutoCAD R12 (AC1009).

## Layers and entities

| Layer | Contents |
| --- | --- |
| DETAIL_LINES | Pen strokes as LINE segments (a curve is a chain of short segments) |
| DETAIL_TEXT | Note text, one TEXT per laid-out line |
| DETAIL_DIMS | Dimension lines, extension lines and value text |
| DETAIL_LEADERS | Note leaders as LINE chains |
| DETAIL_HATCH | Hatch outlines, only when the outline is set (as in the SVG). The pattern is not drawn |
| DETAIL_IMAGES | Outline box of each picture. The picture itself is not exported |

Blocks are not drawn, because their source detail is not in the record. The export reports them.

Units are real inches (`$INSUNITS` = 1). The sheet's y grows down; DXF's grows up, so y is negated.

## Text encoding

AutoCAD's rules for files before R2007 (R12 and R2004 and older) are:

- Text is single-byte. UTF-8 is only used from R2007 on, so a UTF-8 file is not read correctly by R12 or R2004 readers.
- The code page is named in the header variable `$DWGCODEPAGE`. When it is missing, readers assume ANSI_1252.
- Characters outside the code page are written as `\U+XXXX` escapes (4 hex digits; characters above U+FFFF become two surrogate escapes).

The exporter follows those rules:

| Character | Written as |
| --- | --- |
| ASCII (below 0x80) | Its one byte |
| Windows-1252 (including 0x80-0x9F, and 0xA0-0xFF as Latin-1), e.g. é | Its one byte, e.g. é is `E9` |
| Anything else, e.g. Cyrillic Ж | `\U+0416` |
| A backslash followed by `U+` in the text | `\U+005C`, so it is not read as an escape |

The header says `$DWGCODEPAGE` `ANSI_1252`. The file contains no UTF-8 sequences. Line endings are CRLF.

## Sources

- ezdxf, DXF file encoding: https://ezdxf.readthedocs.io/en/stable/dxfinternals/fileencoding.html
- FreeCAD issue 8704 (older AutoCAD files with non-ASCII text): https://github.com/FreeCAD/FreeCAD/issues/8704
- GDAL, AutoCAD DXF driver: https://gdal.org/en/stable/drivers/vector/dxf.html

These describe how the format is read in practice. They are not Autodesk's DXF Reference, and the exporter has not been checked by opening a file in AutoCAD.
