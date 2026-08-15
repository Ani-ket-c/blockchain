const hre = require("hardhat");

async function main() {
  if (hre.network.name === "sepolia") {
    if (!process.env.QUICKNODE_RPC_URL) {
      throw new Error("Missing QUICKNODE_RPC_URL in environment.");
    }
    if (!process.env.DEPLOYER_PRIVATE_KEY) {
      throw new Error("Missing DEPLOYER_PRIVATE_KEY in environment.");
    }
  }

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);

  console.log("Deploying with:", deployer.address);
  console.log("Balance:", hre.ethers.formatEther(balance), "ETH");

  const factory = await hre.ethers.getContractFactory("TransitTipJar");
  const tipJar = await factory.deploy();
  await tipJar.waitForDeployment();

  const deployTx = tipJar.deploymentTransaction();
  const receipt = deployTx ? await deployTx.wait() : null;

  console.log("TransitTipJar deployed at:", await tipJar.getAddress());
  if (receipt) {
    console.log("Deployment block:", receipt.blockNumber);
    console.log("Deployment tx hash:", receipt.hash);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
