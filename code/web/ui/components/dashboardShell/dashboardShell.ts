import { board } from "../board/board";
import { note } from "../note/note";
import { panel } from "../panel/panel";
import { sessionHeaderFrame } from "../sessionHeader/sessionHeader";
import { stickyBarFrame } from "../stickyBar/stickyBar";

export const DASHBOARD_IDS = {
  sticky: "sticky",
  header: "header",
  trackStatus: "trackstatus",
  board: "board",
  boardHead: "board-head",
  boardRows: "rows",
  boardTitle: "board-title",
  boardNote: "board-note",
  map: "map",
  feed: "feed",
} as const;

export function dashboardShell(): string {
  const ids = DASHBOARD_IDS;
  const leaderboard = panel({
    title: "Leaderboard",
    titleId: ids.boardTitle,
    aside: note({ text: "", id: ids.boardNote }),
    body: board({ id: ids.board, headId: ids.boardHead, rowsId: ids.boardRows }),
  });
  const trackMap = panel({ title: "Track map", body: `<div id="${ids.map}" class="track-map-wrap"></div>` });
  return (
    `${stickyBarFrame({ id: ids.sticky })}<div class="page">${sessionHeaderFrame({ id: ids.header })}` +
    `<div id="${ids.trackStatus}"></div>` +
    `<div class="layout">${leaderboard}<div class="side">${trackMap}${panel({ id: ids.feed, body: "" })}</div></div></div>`
  );
}
