// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract TransitTipJar {
    uint256 public constant MAX_NOTE_LENGTH = 280;

    error NotOwner();
    error TipMustBeGreaterThanZero();
    error NoteTooLong(uint256 providedLength, uint256 maxLength);
    error TransferFailed();
    error ReentrantCall();

    struct Tip {
        address supporter;
        uint256 amount;
        string note;
        uint256 timestamp;
    }

    address public immutable owner;
    Tip[] public tips;
    uint256 public totalTips;
    uint256 public totalWithdrawn;

    bool private locked;

    event TipSent(
        address indexed supporter,
        uint256 amount,
        string note,
        uint256 timestamp
    );
    event FundsWithdrawn(
        address indexed owner,
        uint256 amount,
        uint256 timestamp
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert ReentrantCall();
        locked = true;
        _;
        locked = false;
    }

    constructor() {
        owner = msg.sender;
    }

    function sendTip(string calldata note) external payable {
        if (msg.value == 0) revert TipMustBeGreaterThanZero();

        uint256 noteLength = bytes(note).length;
        if (noteLength > MAX_NOTE_LENGTH) {
            revert NoteTooLong(noteLength, MAX_NOTE_LENGTH);
        }

        tips.push(
            Tip({
                supporter: msg.sender,
                amount: msg.value,
                note: note,
                timestamp: block.timestamp
            })
        );
        totalTips += msg.value;

        emit TipSent(msg.sender, msg.value, note, block.timestamp);
    }

    function tipsCount() external view returns (uint256) {
        return tips.length;
    }

    function withdraw() external onlyOwner nonReentrant {
        uint256 amount = address(this).balance;
        totalWithdrawn += amount;

        (bool ok, ) = payable(owner).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit FundsWithdrawn(owner, amount, block.timestamp);
    }
}
