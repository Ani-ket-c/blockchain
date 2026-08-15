export const TRANSIT_TIP_JAR_ABI = [
  "event TipSent(address indexed supporter, uint256 amount, string note, uint256 timestamp)",
  "function sendTip(string note) payable",
  "function MAX_NOTE_LENGTH() view returns (uint256)",
] as const;
