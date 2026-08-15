const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("TransitTipJar", function () {
  async function deployFixture() {
    const [owner, commuter] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("TransitTipJar");
    const contract = await factory.deploy();
    await contract.waitForDeployment();
    return { owner, commuter, contract };
  }

  it("records sender, amount and note in state and event", async function () {
    const { commuter, contract } = await deployFixture();
    const note = "Thanks for keeping schedules updated!";
    const amount = ethers.parseEther("0.001");

    await expect(contract.connect(commuter).sendTip(note, { value: amount }))
      .to.emit(contract, "TipSent")
      .withArgs(commuter.address, amount, note, anyValue);

    const firstTip = await contract.tips(0);
    expect(firstTip.supporter).to.equal(commuter.address);
    expect(firstTip.amount).to.equal(amount);
    expect(firstTip.note).to.equal(note);
  });

  it("enforces max note length in contract", async function () {
    const { commuter, contract } = await deployFixture();
    const maxLength = await contract.MAX_NOTE_LENGTH();
    const oversizedNote = "a".repeat(Number(maxLength) + 1);

    await expect(
      contract.connect(commuter).sendTip(oversizedNote, {
        value: ethers.parseEther("0.001"),
      })
    ).to.be.revertedWithCustomError(contract, "NoteTooLong");
  });

  it("restricts withdraw to owner", async function () {
    const { commuter, contract } = await deployFixture();
    await expect(contract.connect(commuter).withdraw()).to.be.revertedWithCustomError(
      contract,
      "NotOwner"
    );
  });

  it("updates state before external transfer and empties balance", async function () {
    const { owner, commuter, contract } = await deployFixture();
    await contract.connect(commuter).sendTip("bus stop hero", {
      value: ethers.parseEther("0.002"),
    });

    const before = await contract.totalWithdrawn();
    await contract.connect(owner).withdraw();
    const after = await contract.totalWithdrawn();

    expect(after).to.be.gt(before);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });
});
