// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title TillGuardVault
/// @notice ERC-20 USDC vault with a shared daily allowance for its owner and staff.
/// @dev Amounts use USDC's six-decimal base units. For Arc Testnet, supply
///      0x3600000000000000000000000000000000000000 as usdc_. Native currency
///      is not accepted or transferred. Day changes never move or clear balances.
contract TillGuardVault is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice The ERC-20 USDC contract used for all vault transfers.
    IERC20 public immutable usdc;
    /// @notice Maximum spending per local day, in USDC base units.
    uint256 public dailyLimit;
    /// @notice Local time minus UTC in seconds, between -50400 and 50400.
    int32 public utcOffset;
    /// @notice Whether an address may spend alongside the owner.
    mapping(address operator => bool allowed) public isOperator;
    /// @notice Total spending charged to each local day key.
    mapping(uint256 day => uint256 amount) public spentOnDay;

    error ZeroAddress();
    error InvalidUtcOffset(int32 offset);
    error NotAuthorized();
    error InvalidRecipient(address recipient);
    error ZeroAmount();
    error MemoTooLong(uint256 length);
    error ExceedsDailyAllowance(uint256 amount, uint256 remaining);
    error OwnershipRenunciationDisabled();

    /// @notice Emitted when the daily spending limit is initialized or changed.
    event DailyLimitUpdated(uint256 oldLimit, uint256 newLimit);
    /// @notice Emitted when a staff member's authorization is set.
    event OperatorUpdated(address indexed operator, bool allowed);
    /// @notice Emitted when the local UTC offset is initialized or changed.
    event UtcOffsetUpdated(int32 oldOffset, int32 newOffset);
    /// @notice Emitted after a successful USDC spend.
    event Spent(
        address indexed spender,
        address indexed to,
        uint256 amount,
        uint256 indexed day,
        string memo
    );
    /// @notice Emitted after a successful USDC deposit through deposit().
    event Deposited(address indexed from, uint256 amount);

    /// @param owner_ Initial owner, who must accept any subsequent ownership transfer.
    /// @param usdc_ ERC-20 USDC address; must be nonzero.
    /// @param dailyLimit_ Initial daily allowance in USDC base units.
    /// @param utcOffset_ Local time minus UTC, in seconds.
    constructor(address owner_, IERC20 usdc_, uint256 dailyLimit_, int32 utcOffset_)
        Ownable(owner_)
    {
        if (address(usdc_) == address(0)) revert ZeroAddress();
        _validateUtcOffset(utcOffset_);
        usdc = usdc_;
        dailyLimit = dailyLimit_;
        utcOffset = utcOffset_;
        emit DailyLimitUpdated(0, dailyLimit_);
        emit UtcOffsetUpdated(0, utcOffset_);
    }

    /// @notice Changes the limit immediately, without clearing spending already recorded.
    function setDailyLimit(uint256 newLimit) external onlyOwner {
        uint256 oldLimit = dailyLimit;
        dailyLimit = newLimit;
        emit DailyLimitUpdated(oldLimit, newLimit);
    }

    /// @notice Authorizes or revokes a nonzero staff address.
    function setOperator(address operator, bool allowed) external onlyOwner {
        if (operator == address(0)) revert ZeroAddress();
        isOperator[operator] = allowed;
        emit OperatorUpdated(operator, allowed);
    }

    /// @notice Changes the local midnight used for day accounting immediately.
    /// @dev Historical day entries are preserved; changing the offset can select
    ///      a different current day key. No balance or spending entry is reset.
    function setUtcOffset(int32 newOffset) external onlyOwner {
        _validateUtcOffset(newOffset);
        int32 oldOffset = utcOffset;
        utcOffset = newOffset;
        emit UtcOffsetUpdated(oldOffset, newOffset);
    }

    /// @notice Ownership cannot be renounced, so administration remains available.
    function renounceOwnership() public pure override {
        revert OwnershipRenunciationDisabled();
    }

    /// @notice Spends USDC within the shared daily allowance, including for the owner.
    /// @param to Nonzero recipient other than this vault.
    /// @param amount Positive USDC amount in base units.
    /// @param memo Public payment memo of at most 140 bytes.
    function spend(address to, uint256 amount, string calldata memo) external nonReentrant {
        if (msg.sender != owner() && !isOperator[msg.sender]) revert NotAuthorized();
        if (to == address(0) || to == address(this)) revert InvalidRecipient(to);
        if (amount == 0) revert ZeroAmount();
        uint256 memoLength = bytes(memo).length;
        if (memoLength > 140) revert MemoTooLong(memoLength);

        uint256 day = currentDay();
        uint256 alreadySpent = spentOnDay[day];
        uint256 limit = dailyLimit;
        uint256 remaining = limit > alreadySpent ? limit - alreadySpent : 0;
        if (amount > remaining) revert ExceedsDailyAllowance(amount, remaining);

        spentOnDay[day] = alreadySpent + amount;
        usdc.safeTransfer(to, amount);
        emit Spent(msg.sender, to, amount, day, memo);
    }

    /// @notice Deposits USDC from any caller who has approved this vault.
    /// @param amount Positive amount in USDC base units.
    function deposit(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit Deposited(msg.sender, amount);
    }

    /// @notice Returns the current local day key, using local time minus UTC.
    function currentDay() public view returns (uint256) {
        return uint256(int256(block.timestamp) + int256(utcOffset)) / 1 days;
    }

    /// @notice Returns USDC base units spent on the current local day.
    function spentToday() public view returns (uint256) {
        return spentOnDay[currentDay()];
    }

    /// @notice Returns the remaining allowance, or zero if the limit was lowered below spending.
    function remainingToday() public view returns (uint256) {
        uint256 spent = spentToday();
        uint256 limit = dailyLimit;
        return limit > spent ? limit - spent : 0;
    }

    /// @notice Returns the UTC timestamp of the next local midnight.
    /// @dev Branches on the offset sign so negative offsets are added, not unsigned-subtracted.
    function nextResetTimestamp() external view returns (uint256) {
        uint256 nextLocalMidnight = (currentDay() + 1) * 1 days;
        int256 offset = int256(utcOffset);
        return offset >= 0
            ? nextLocalMidnight - uint256(offset)
            : nextLocalMidnight + uint256(-offset);
    }

    /// @notice Returns this vault's ERC-20 USDC balance, not its native balance.
    function vaultBalance() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    /// @dev Restricts the UTC offset to plus or minus fourteen hours.
    function _validateUtcOffset(int32 offset) private pure {
        if (offset < -50400 || offset > 50400) revert InvalidUtcOffset(offset);
    }
}
