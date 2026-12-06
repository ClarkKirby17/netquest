/* Network Explorer maps. Checked by a script for equal row widths, one
   spawn, device counts matching GAMES["network-explorer"].anchors(), and
   every device reachable from the spawn.

   Legend
     #  wall          .  floor        ,  carpet       _  raised floor (data center)
     =  desk          [  rack         ~  cable tray   +  doorway       @  spawn
     R router  S switch  V server  P computer  M modem  F firewall  A wireless AP  C cable rack

   The n-th device letter in reading order (left→right, top→bottom) is
   anchor "<kind>-n", e.g. the second R is "router-2". */

export type MapId = "lab" | "office" | "datacenter";

export type MapDef = {
  rows: string[];
  labels: [number, number, string][];
};

export const DEVICE_KIND: Record<string, string> = {
  R: "router",
  S: "switch",
  V: "server",
  P: "pc",
  M: "modem",
  F: "firewall",
  A: "ap",
  C: "cable",
};

export const MAPS: Record<MapId, MapDef> = {
  lab: {
    rows: [
      "##############################",
      "#@...........#...............#",
      "#..==P==.....#...[[R[[.......#",
      "#............+...............#",
      "#..==P==.....#...[[S[[...F...#",
      "#............#...............#",
      "#..==P==.....#...[[V[[.......#",
      "#............#.......~.......#",
      "######+#######.......~.......#",
      "#............#.......M.......#",
      "#....A.......+...............#",
      "#............#..R........S...#",
      "#..C.........#...............#",
      "#............#...............#",
      "##############################",
    ],
    labels: [[6, 1, "WORKSTATIONS"], [20, 1, "NETWORK CORE"], [6, 9, "WIRELESS BAY"], [20, 12, "EDGE"]],
  },
  office: {
    rows: [
      "##############################",
      "#@........#,,,,,,,,,,,,,,,,,,#",
      "#.........#,=P=,,=P=,,=P=,,A,#",
      "#.........+,,,,,,,,,,,,,,,,,,#",
      "#.........#,=P=,,=P=,,=P=,,,,#",
      "#.........#,,,,,,,,,,,,,,,,,,#",
      "####+######,,,,,,,,,,,,,,,A,,#",
      "#.........#,,,,,,,,,,,,,,,,,,#",
      "#..S...R..+,,,,====,,,,,,,,,,#",
      "#.........#,,,,,,,,,,,,,,,,,,#",
      "#...M.....#,,,,,,,,,,,,,,,,,,#",
      "##############################",
    ],
    labels: [[5, 1, "LOBBY"], [19, 1, "OPEN OFFICE"], [5, 7, "COMMS CLOSET"]],
  },
  datacenter: {
    rows: [
      "##############################",
      "#@...........#_______________#",
      "#............#__[V[__[V[__[V[#",
      "#............+_______________#",
      "#...F........#~~~~~~~~~~~~~~_#",
      "#............#_______________#",
      "#..R.....R...#__[V[__[V[__[V[#",
      "#............#_______________#",
      "#............#__[S[__[S[__[S[#",
      "#............+_______________#",
      "##############################",
    ],
    labels: [[6, 1, "NOC"], [21, 1, "SERVER HALL"]],
  },
};
