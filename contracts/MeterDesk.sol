// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Interfaces for QoreChain's EVM precompiles (lowercase addresses —
///         the compiler rejects mixed case). See docs.qorechain.io, Workshop 2.
interface IPqcVerify {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool);
}

interface IPqcKeyStatus {
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

IPqcVerify constant PQC_VERIFY = IPqcVerify(0x0000000000000000000000000000000000000a01);
IPqcKeyStatus constant PQC_KEYS = IPqcKeyStatus(0x0000000000000000000000000000000000000a02);

/// @title MeterDesk
/// @notice Pays a provider for metered API usage against a meter ticket signed
///         with the provider's ML-DSA-87 key. The signature is verified on
///         chain by the pqcVerify precompile; the provider's key must be
///         registered on chain with proof of possession (pqcKeyStatus). The
///         spending mandate — a per-payment cap and a per-buyer daily cap —
///         lives in this contract, so the paying agent's own code holds no
///         limits: the chain refuses what the mandate forbids.
///
/// Ticket message (must match the provider's signer byte-for-byte):
///   "QoreMeter ticket" | chainId | desk address | provider | buyer |
///   calls | totalPrice | nonce | expiry      (abi.encodePacked)
///
/// All amounts are in wei, the EVM denomination (1 QOR = 10^18 wei).
contract MeterDesk {
    struct Ticket {
        address provider;
        address buyer;
        uint64 calls;
        uint256 totalPrice; // wei
        uint64 nonce;
        uint64 expiry;
    }

    uint256 public immutable perPaymentCap; // wei
    uint256 public immutable dailyCap; // wei, per buyer per day
    mapping(address provider => uint64 lastNonce) public ticketNonce;
    mapping(address buyer => mapping(uint64 day => uint256 spent)) public spentOnDay;

    event Paid(address indexed provider, address indexed buyer, uint64 calls, uint256 totalPrice, uint64 nonce);
    event TicketRefused(address indexed provider, uint64 nonce, string reason);

    error BadProviderSignature();
    error ProviderKeyNotRegistered();
    error ProviderKeyNotProven();
    error TicketAlreadyUsed();
    error TicketExpired();
    error OverPerPaymentCap();
    error OverDailyCap();
    error TransferFailed();

    constructor(uint256 perPaymentCap_, uint256 dailyCap_) payable {
        perPaymentCap = perPaymentCap_;
        dailyCap = dailyCap_;
    }

    function ticketMessage(Ticket calldata t) public view returns (bytes memory) {
        return abi.encodePacked(
            "QoreMeter ticket", block.chainid, address(this), t.provider, t.buyer, t.calls, t.totalPrice, t.nonce, t.expiry
        );
    }

    /// @notice Pay a provider against its PQ-signed meter ticket. Anyone may
    ///         relay; what matters is the provider's signature and the caps.
    /// @dev    The desk must hold a QOR balance (funded by the buyer/owner).
    function pay(Ticket calldata t, bytes calldata mldsaSignature) external {
        (bool registered,, bytes memory pubkey, bool proven) = PQC_KEYS.pqcKeyStatus(t.provider);
        if (!registered || pubkey.length == 0) revert ProviderKeyNotRegistered();
        if (!proven) revert ProviderKeyNotProven();
        if (!PQC_VERIFY.pqcVerify(pubkey, mldsaSignature, ticketMessage(t))) revert BadProviderSignature();
        if (t.nonce <= ticketNonce[t.provider]) revert TicketAlreadyUsed();
        if (block.timestamp > t.expiry) revert TicketExpired();
        if (t.totalPrice > perPaymentCap) revert OverPerPaymentCap();

        uint64 today = uint64(block.timestamp / 1 days);
        uint256 spent = spentOnDay[t.buyer][today] + t.totalPrice;
        if (spent > dailyCap) revert OverDailyCap();

        ticketNonce[t.provider] = t.nonce;
        spentOnDay[t.buyer][today] = spent;
        emit Paid(t.provider, t.buyer, t.calls, t.totalPrice, t.nonce);

        (bool ok,) = t.provider.call{value: t.totalPrice}("");
        if (!ok) revert TransferFailed();
    }

    receive() external payable {}
}
