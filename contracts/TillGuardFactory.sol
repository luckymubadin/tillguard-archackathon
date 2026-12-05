// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {TillGuardVault} from "./TillGuardVault.sol";

/// @title TillGuardFactory
/// @notice Permissionless factory allowing each caller to create one TillGuard vault.
/// @dev Has no owner or privileged functions. For Arc Testnet, supply the ERC-20
///      USDC address 0x3600000000000000000000000000000000000000 at construction.
contract TillGuardFactory {
    /// @notice ERC-20 USDC used by all vaults created by this factory.
    IERC20 public immutable usdc;
    /// @notice Vault created by each caller; unchanged by later vault ownership transfers.
    mapping(address owner => address vault) public vaultOf;
    /// @notice Whether a vault was created by this factory.
    mapping(address vault => bool created) public isVault;

    error ZeroAddress();
    error VaultAlreadyExists(address existing);

    /// @notice Emitted when a caller creates their vault.
    event VaultCreated(address indexed owner, address indexed vault, uint256 dailyLimit);

    /// @param usdc_ Nonzero ERC-20 USDC address for all newly created vaults.
    constructor(IERC20 usdc_) {
        if (address(usdc_) == address(0)) revert ZeroAddress();
        usdc = usdc_;
    }

    /// @notice Creates the caller's sole vault, owned directly by that caller.
    /// @param dailyLimit Daily spending allowance in six-decimal USDC base units.
    /// @param utcOffset Local time minus UTC in seconds, bounded to plus or minus fourteen hours.
    /// @return vault Address of the newly deployed vault.
    function createVault(uint256 dailyLimit, int32 utcOffset) external returns (address vault) {
        address existing = vaultOf[msg.sender];
        if (existing != address(0)) revert VaultAlreadyExists(existing);

        vault = address(new TillGuardVault(msg.sender, usdc, dailyLimit, utcOffset));
        vaultOf[msg.sender] = vault;
        isVault[vault] = true;
        emit VaultCreated(msg.sender, vault, dailyLimit);
    }
}
