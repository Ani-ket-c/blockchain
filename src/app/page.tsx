"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BrowserProvider, Contract, JsonRpcProvider, formatEther, parseEther } from "ethers";
import { TRANSIT_TIP_JAR_ABI } from "@/lib/transitTipJarAbi";
import styles from "./page.module.css";

const SEPOLIA_CHAIN_ID = 11155111;
const EXPECTED_CHAIN_ID = Number(process.env.NEXT_PUBLIC_EXPECTED_CHAIN_ID ?? SEPOLIA_CHAIN_ID);
const EXPECTED_NETWORK_NAME = process.env.NEXT_PUBLIC_EXPECTED_NETWORK_NAME ?? "Sepolia";
const FALLBACK_SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_TIPJAR_ADDRESS ?? "";
const DEPLOYMENT_BLOCK = Number(process.env.NEXT_PUBLIC_DEPLOYMENT_BLOCK ?? 0);

type TipEvent = {
  txHash: string;
  sender: string;
  amountWei: string;
  note: string;
  timestamp: number;
  blockNumber: number;
  logIndex: number;
};

type UiStatus = {
  tone: "neutral" | "success" | "warning" | "error";
  text: string;
};

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener: (event: string, listener: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function isUserRejectedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const typedError = error as { code?: number; message?: string; shortMessage?: string };

  return (
    typedError.code === 4001 ||
    typedError.message?.includes("ACTION_REJECTED") === true ||
    typedError.shortMessage?.includes("user rejected action") === true
  );
}

function parseTipsFromLogs(logs: Awaited<ReturnType<Contract["queryFilter"]>>): TipEvent[] {
  const parsed = logs
    .map((log) => {
      if (!("args" in log)) return null;

      const [sender, amount, note, timestamp] = log.args as unknown as [
        string,
        bigint,
        string,
        bigint,
      ];

      return {
        txHash: log.transactionHash,
        sender,
        amountWei: amount.toString(),
        note,
        timestamp: Number(timestamp),
        blockNumber: log.blockNumber,
        logIndex: log.index,
      };
    })
    .filter((item): item is TipEvent => item !== null)
    .sort((a, b) => {
      if (a.blockNumber === b.blockNumber) return b.logIndex - a.logIndex;
      return b.blockNumber - a.blockNumber;
    });

  return parsed;
}

export default function Home() {
  const [walletAddress, setWalletAddress] = useState<string>("");
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [tipAmount, setTipAmount] = useState<string>("0.001");
  const [note, setNote] = useState<string>("");
  const [tips, setTips] = useState<TipEvent[]>([]);
  const [isLoadingWall, setIsLoadingWall] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [status, setStatus] = useState<UiStatus>({
    tone: "neutral",
    text: "Connect wallet on Sepolia to send a tip.",
  });
  const [txHash, setTxHash] = useState<string>("");

  const readProvider = useMemo(
    () => new JsonRpcProvider(process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ?? FALLBACK_SEPOLIA_RPC),
    []
  );

  const loadTipsFromLogs = useCallback(async () => {
    if (!CONTRACT_ADDRESS) {
      setStatus({
        tone: "warning",
        text: "Missing NEXT_PUBLIC_TIPJAR_ADDRESS. Add it to .env.local.",
      });
      setIsLoadingWall(false);
      return;
    }

    setIsLoadingWall(true);
    const contract = new Contract(CONTRACT_ADDRESS, TRANSIT_TIP_JAR_ABI, readProvider);
    const logs = await contract.queryFilter(contract.filters.TipSent(), DEPLOYMENT_BLOCK, "latest");
    setTips(parseTipsFromLogs(logs));
    setIsLoadingWall(false);
  }, [readProvider]);

  useEffect(() => {
    let mounted = true;
    const ethereum = window.ethereum;

    const syncWalletState = async () => {
      if (!ethereum) return;

      const [accounts, chainIdHex] = await Promise.all([
        ethereum.request({ method: "eth_accounts" }),
        ethereum.request({ method: "eth_chainId" }),
      ]);

      if (!mounted) return;

      const accountList = accounts as string[];
      const chainId = Number.parseInt(chainIdHex as string, 16);

      setWalletAddress(accountList[0] ?? "");
      setWalletChainId(Number.isFinite(chainId) ? chainId : null);
    };

    const onAccountsChanged = (accounts: unknown) => {
      const updatedAccounts = accounts as string[];
      setWalletAddress(updatedAccounts[0] ?? "");
    };

    const onChainChanged = (chainIdHex: unknown) => {
      const parsed = Number.parseInt(chainIdHex as string, 16);
      setWalletChainId(Number.isFinite(parsed) ? parsed : null);
    };

    const bootstrap = async () => {
      await syncWalletState();
      await loadTipsFromLogs();
    };

    void bootstrap();

    if (ethereum) {
      ethereum.on("accountsChanged", onAccountsChanged);
      ethereum.on("chainChanged", onChainChanged);
    }

    return () => {
      mounted = false;
      if (ethereum) {
        ethereum.removeListener("accountsChanged", onAccountsChanged);
        ethereum.removeListener("chainChanged", onChainChanged);
      }
    };
  }, [loadTipsFromLogs]);

  useEffect(() => {
    if (!CONTRACT_ADDRESS) return;

    const contract = new Contract(CONTRACT_ADDRESS, TRANSIT_TIP_JAR_ABI, readProvider);

    const onTipSent = async () => {
      await loadTipsFromLogs();
    };

    contract.on("TipSent", onTipSent);
    return () => {
      contract.off("TipSent", onTipSent);
    };
  }, [loadTipsFromLogs, readProvider]);

  const connectWallet = async () => {
    const ethereum = window.ethereum;
    if (!ethereum) {
      setStatus({
        tone: "error",
        text: "No wallet detected. Install MetaMask or another EVM wallet.",
      });
      return;
    }

    try {
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const chainIdHex = (await ethereum.request({ method: "eth_chainId" })) as string;
      const chainId = Number.parseInt(chainIdHex, 16);

      setWalletAddress(accounts[0] ?? "");
      setWalletChainId(Number.isFinite(chainId) ? chainId : null);
      setStatus({
        tone: chainId === EXPECTED_CHAIN_ID ? "success" : "warning",
        text:
          chainId === EXPECTED_CHAIN_ID
            ? "Wallet connected."
            : `Connected, but switch your wallet network to ${EXPECTED_NETWORK_NAME} (chain ${EXPECTED_CHAIN_ID}).`,
      });
    } catch (error) {
      if (isUserRejectedError(error)) {
        setStatus({
          tone: "warning",
          text: "Wallet connection request was rejected.",
        });
        return;
      }

      setStatus({
        tone: "error",
        text: `Wallet connection failed: ${String(
          (error as { shortMessage?: string }).shortMessage ?? (error as Error).message
        )}`,
      });
    }
  };

  const sendTip = async () => {
    if (!window.ethereum) {
      setStatus({ tone: "error", text: "No wallet detected." });
      return;
    }
    if (!CONTRACT_ADDRESS) {
      setStatus({ tone: "error", text: "Contract address is missing in environment." });
      return;
    }
    if (walletChainId !== EXPECTED_CHAIN_ID) {
      setStatus({
        tone: "warning",
        text: `Switch to ${EXPECTED_NETWORK_NAME} (chain ${EXPECTED_CHAIN_ID}) before sending a tip.`,
      });
      return;
    }

    if (note.length > 280) {
      setStatus({
        tone: "warning",
        text: "Note is too long. Max length is 280 characters.",
      });
      return;
    }

    let value: bigint;
    try {
      value = parseEther(tipAmount);
    } catch {
      setStatus({ tone: "warning", text: "Tip amount must be a valid ETH number." });
      return;
    }

    if (value <= 0n) {
      setStatus({ tone: "warning", text: "Tip amount must be greater than zero." });
      return;
    }

    setIsSending(true);
    setTxHash("");

    try {
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new Contract(CONTRACT_ADDRESS, TRANSIT_TIP_JAR_ABI, signer);

      setStatus({ tone: "neutral", text: "Waiting for wallet confirmation..." });
      const tx = await contract.sendTip(note, { value });
      setTxHash(tx.hash);
      setStatus({ tone: "neutral", text: "Transaction submitted. Waiting for confirmation..." });

      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        setStatus({
          tone: "error",
          text: "Transaction was mined but failed (reverted). No tip recorded.",
        });
        setIsSending(false);
        return;
      }

      setStatus({ tone: "success", text: "Tip confirmed on-chain and added to the wall." });
      setNote("");
      await loadTipsFromLogs();
    } catch (error) {
      if (isUserRejectedError(error)) {
        setStatus({
          tone: "warning",
          text: "Wallet transaction prompt was rejected.",
        });
      } else {
        setStatus({
          tone: "error",
          text: `Sending tip failed: ${String(
            (error as { shortMessage?: string }).shortMessage ?? (error as Error).message
          )}`,
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section className={styles.hero}>
          <h1>Keep Ifeoma&apos;s Bus Timetable Live</h1>
          <p>Send a Sepolia tip with a short note. The supporter wall is built from contract events.</p>
        </section>

        <section className={styles.card}>
          <div className={styles.row}>
            <button type="button" onClick={connectWallet} className={styles.button}>
              {walletAddress ? "Wallet Connected" : "Connect Wallet"}
            </button>
            <div className={styles.walletInfo}>
              <span>{walletAddress ? shortAddress(walletAddress) : "Not connected"}</span>
              <span>
                Network:{" "}
                {walletChainId === null
                  ? "Unknown"
                  : walletChainId === EXPECTED_CHAIN_ID
                    ? EXPECTED_NETWORK_NAME
                    : `Chain ${walletChainId} (wrong network)`}
              </span>
            </div>
          </div>

          <label className={styles.field}>
            Tip amount (ETH)
            <input
              value={tipAmount}
              onChange={(event) => setTipAmount(event.target.value)}
              className={styles.input}
              inputMode="decimal"
            />
          </label>

          <label className={styles.field}>
            Note (max 280 chars)
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={280}
              className={styles.textarea}
              rows={4}
            />
          </label>

          <button type="button" onClick={sendTip} className={styles.button} disabled={isSending}>
            {isSending ? "Sending..." : "Send Tip"}
          </button>

          <p className={`${styles.status} ${styles[status.tone]}`}>{status.text}</p>
          {txHash ? (
            <p className={styles.txHash}>
              Tx:{" "}
              <a
                href={`https://sepolia.etherscan.io/tx/${txHash}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                {txHash}
              </a>
            </p>
          ) : null}
        </section>

        <section className={styles.card}>
          <h2>Live Supporter Wall</h2>
          <p className={styles.muted}>Entries are decoded from on-chain TipSent event logs.</p>
          {isLoadingWall ? (
            <p>Loading tips...</p>
          ) : tips.length === 0 ? (
            <p>No tips yet. Be the first supporter.</p>
          ) : (
            <ul className={styles.wall}>
              {tips.map((tip) => (
                <li key={`${tip.txHash}-${tip.logIndex}`} className={styles.tip}>
                  <div className={styles.tipHeader}>
                    <strong>{shortAddress(tip.sender)}</strong>
                    <span>{formatEther(BigInt(tip.amountWei))} ETH</span>
                  </div>
                  <p>{tip.note || "(no note)"}</p>
                  <small>
                    {new Date(tip.timestamp * 1000).toLocaleString()} ·{" "}
                    <a
                      href={`https://sepolia.etherscan.io/tx/${tip.txHash}`}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      view tx
                    </a>
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
