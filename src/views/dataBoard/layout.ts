import { getPanelOption, type PanelConfig } from "./model";

/** 从上到下、同行从左到右寻找空位，允许后面的卡片补进前面留下的空格。 */
export function placePanels(panels: readonly PanelConfig[], columnCount: 1 | 3) {
  const occupied: boolean[][] = [];

  function isFree(row: number, column: number, rows: number, columns: number) {
    for (let y = row; y < row + rows; y++) {
      for (let x = column; x < column + columns; x++) {
        if (occupied[y]?.[x]) return false;
      }
    }
    return true;
  }

  const placements = panels.map(panel => {
    const { chart } = getPanelOption(panel.type);
    const columns = chart === "bar" && columnCount === 3 ? 2 : 1;
    // 图表跨两行，CSS 会把两行之间的间距计入图表高度。
    const rows = chart === "stats" ? 1 : 2;
    let row = 0;
    let column = 0;
    while (!isFree(row, column, rows, columns)) {
      column++;
      if (column + columns > columnCount) {
        column = 0;
        row++;
      }
    }
    for (let y = row; y < row + rows; y++) {
      occupied[y] ??= [];
      for (let x = column; x < column + columns; x++) occupied[y][x] = true;
    }
    return { id: panel.id, row, column, rows, columns };
  });

  return new Map(
    placements.map(({ id, row, column, rows, columns }) => {
      // 柱状图先按两列排位；整个高度都没有同行卡片时才扩至三列。
      const unusedColumn = column === 0 ? 2 : 0;
      const fullWidth = columns === 2 && isFree(row, unusedColumn, rows, 1);
      return [
        id,
        {
          gridRow: `${row + 1} / span ${rows}`,
          gridColumn: fullWidth ? "1 / -1" : `${column + 1} / span ${columns}`
        }
      ];
    })
  );
}
