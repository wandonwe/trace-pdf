// SPDX-License-Identifier: Apache-2.0
/**
 * How a caption is numbered: "Figure 3", "Table S4", "Supplementary Table 2", "eFigure 1", "Extended Data Fig. 2",
 * "Table A.1", "表 3". Four places read it, and each knew plain numbers only: a table of a supplement had no caption,
 * and a table that is found by its caption was not found.
 */
const PREFIX = String.raw`(?:(?:supplement(?:ary|al)?|extended\s+data|online|appendix)\s+|e(?=table|fig))?`;
const NUMBER = String.raw`(?:[A-Z]{1,2}[-.]?)?\d+(?:\.\d+)?`;
export const FIGURE_OR_TABLE = new RegExp(String.raw`^${PREFIX}(?:figure|fig\.?|table|图|表|圖)\s*${NUMBER}`, 'i');
export const TABLE_LABEL = new RegExp(String.raw`^${PREFIX}(?:table|表)`, 'i');
/** With the stop after it, no sentence that merely speaks of the table. */
export const TABLE_CAPTION = new RegExp(String.raw`^${PREFIX}(?:table|表)\s*(?:${NUMBER}|[IVXLC]+)\s*[.:：]`, 'i');
export const TABLE_NUMBER = new RegExp(String.raw`^${PREFIX}(?:table|表)\s*(?:${NUMBER}|[IVXLC]+)\b`, 'i');
