/**
 * Marketplace Service
 * Handles all marketplace operations including listing, buying, and canceling mAIners
 */

import { get } from 'svelte/store';
import { store, canisterIds } from '../stores/store';
import type { Principal } from '@dfinity/principal';
import { Principal as PrincipalClass } from '@dfinity/principal';
import { MARKETPLACE_DISABLED_MESSAGE, MARKETPLACE_ENABLED } from './config/featureFlags';

export interface MarketplaceListing {
  address: string;
  mainerType: { Own?: null; ShareAgent?: null };
  listedTimestamp: bigint;
  listedBy: Principal;
  priceE8S: bigint;
  reservedBy: [] | [Principal];
}

const marketplaceDisabledError = () => ({
  success: false as const,
  error: MARKETPLACE_DISABLED_MESSAGE,
});

export class MarketplaceService {
  /**
   * List a mAIner for sale on the marketplace
   * Uses ICRC37 approve_tokens with price as token_id and mAIner address as memo
   */
  static async listMainer(mainerAddress: string, priceICP: number): Promise<{ success: boolean; transactionId?: bigint; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return marketplaceDisabledError();
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      if (!$store.isAuthed || !$store.principal) {
        throw new Error('User not authenticated. Please connect your wallet.');
      }
      
      // Check if user owns this mAIner
      const userMainers = $store.userMainerAgentCanistersInfo || [];
      const ownsMainer = userMainers.some(m => m.address === mainerAddress);
      
      if (!ownsMainer) {
        console.error('❌ User does not own mAIner:', {
          attemptedAddress: mainerAddress,
          ownedAddresses: userMainers.map(m => m.address)
        });
        throw new Error(`You don't own this mAIner (${mainerAddress}). Please refresh the page and try again.`);
      }
      
      // Convert ICP to e8s (smallest unit)
      // Use string multiplication to avoid floating point precision issues
      const priceE8s = BigInt(Math.round(priceICP * 100_000_000));
      
      console.log('💰 Price Conversion:', {
        inputICP: priceICP,
        calculatedE8s: priceICP * 100_000_000,
        roundedE8s: Math.round(priceICP * 100_000_000),
        finalE8s: priceE8s.toString(),
        backToICP: Number(priceE8s) / 100_000_000
      });
      
      // Minimum price check (0.01 ICP = 1,000,000 e8s)
      if (priceE8s < 1_000_000n) {
        throw new Error('Price must be at least 0.01 ICP');
      }
      
      // Encode mAIner address as blob
      const mainerAddressBlob = new TextEncoder().encode(mainerAddress);
      
      // Get GameState canister principal
      const gameStatePrincipal = PrincipalClass.fromText(canisterIds.gameStateCanisterId);
      
      // Prepare approve args
      const approveArgs = [{
        token_id: priceE8s,
        approval_info: {
          spender: {
            owner: gameStatePrincipal,
            subaccount: []
          },
          from_subaccount: [],
          expires_at: [],
          memo: [mainerAddressBlob],
          created_at_time: [] // Optional field, let backend set timestamp
        }
      }];
      
      console.log('🔍 DEBUG: Listing mAIner', {
        user: $store.principal.toText(),
        address: mainerAddress,
        priceE8s: priceE8s.toString(),
        priceICP,
        isAuthed: $store.isAuthed,
        hasActor: !!$store.gameStateCanisterActor,
        ownedMainers: $store.userMainerAgentCanistersInfo?.map(m => m.address) || []
      });
      
      const result = await $store.gameStateCanisterActor.icrc37_approve_tokens(approveArgs);
      
      console.log('List result:', result);
      
      if (!result || result.length === 0) {
        throw new Error('No response from canister');
      }
      
      // Result is vec opt ApproveTokenResult, so result[0] is an optional (array)
      const firstOptional = result[0];
      
      if (!firstOptional || firstOptional.length === 0) {
        throw new Error('No result returned from approve tokens');
      }
      
      // Unwrap the optional to get the actual result
      const firstResult = firstOptional[0];
      
      if ('Ok' in firstResult) {
        return {
          success: true,
          transactionId: firstResult.Ok
        };
      } else if ('Err' in firstResult) {
        throw new Error(`Listing failed: ${JSON.stringify(firstResult.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('Error listing mAIner:', error);
      return {
        success: false,
        error: error.message || 'Failed to list mAIner'
      };
    }
  }
  
  /**
   * Cancel a reservation (for buyers who reserved but didn't complete purchase)
   */
  static async cancelReservation(mainerAddress: string): Promise<{ success: boolean; alreadyCleared?: boolean; error?: string }> {
    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      console.log('Canceling reservation for mAIner:', mainerAddress);
      
      const result = await $store.gameStateCanisterActor.cancelMarketplaceReservation({
        address: mainerAddress
      });
      
      console.log('Cancel reservation result:', result);
      
      if ('Ok' in result) {
        return { success: true };
      } else if ('Err' in result) {
        // Handle specific error cases
        const errorStr = JSON.stringify(result.Err);
        
        // If Unauthorized, it usually means the reservation doesn't exist (already cleared or sale completed)
        if (errorStr.includes('Unauthorized')) {
          console.log('⚠️ Reservation not found or already cleared - treating as success');
          return { success: true, alreadyCleared: true };
        }
        
        throw new Error(`Cancel reservation failed: ${errorStr}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error: any) {
      console.error('Error canceling reservation:', error);
      return {
        success: false,
        error: error.message || 'Failed to cancel reservation'
      };
    }
  }

  /**
   * Check if user has an active reservation
   */
  static async getUserReservation(): Promise<{ success: boolean; reservation?: any; error?: string }> {
    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      if (!$store.isAuthed) {
        return { success: true, reservation: null };
      }
      
      const reservation = await $store.gameStateCanisterActor.getUserMarketplaceReservation();
      
      // The backend returns ?MainerMarketplaceListing
      // Candid optional types come as empty array [] when null, or [value] when present
      let actualReservation = null;
      
      if (Array.isArray(reservation)) {
        if (reservation.length > 0) {
          // Extract the first element from the array
          actualReservation = reservation[0];
        }
        // else: empty array means no reservation
      } else if (reservation) {
        // Direct object (shouldn't happen but handle it)
        actualReservation = reservation;
      }
      
      return {
        success: true,
        reservation: actualReservation
      };
      
    } catch (error) {
      console.error('Error checking user reservation:', error);
      return {
        success: false,
        error: error.message || 'Failed to check reservation'
      };
    }
  }

  /**
   * Clear any stale reservation the user might have (call on page load)
   */
  static async clearStaleReservation(): Promise<{ success: boolean; hadReservation: boolean; error?: string }> {
    try {
      console.log('🔍 Checking for existing reservation...');
      const reservationResult = await this.getUserReservation();
      
      console.log('📋 Reservation check result:', reservationResult);
      
      if (!reservationResult.success) {
        console.error('❌ Failed to check reservation:', reservationResult.error);
        return { success: false, hadReservation: false, error: reservationResult.error };
      }
      
      // Check if reservation exists (handle both null and empty array from Candid optional)
      const hasReservation = reservationResult.reservation && 
                            !(Array.isArray(reservationResult.reservation) && reservationResult.reservation.length === 0);
      
      if (!hasReservation) {
        console.log('✅ No reservation found');
        return { success: true, hadReservation: false };
      }
      
      // Extract the actual reservation object (might be wrapped in array)
      const reservation = Array.isArray(reservationResult.reservation) && reservationResult.reservation.length > 0
        ? reservationResult.reservation[0]
        : reservationResult.reservation;
      
      console.log('🔧 Found stale reservation, clearing:', {
        address: reservation.address,
        priceE8S: reservation.priceE8S,
        listedBy: reservation.listedBy?.toString?.() || reservation.listedBy
      });
      
      // Cancel the stale reservation
      const cancelResult = await this.cancelReservation(reservation.address);
      
      console.log('🔧 Cancel result:', cancelResult);
      
      if (cancelResult.success) {
        console.log('✅ Successfully cleared stale reservation and returned mAIner to marketplace');
        return { success: true, hadReservation: true };
      } else {
        console.error('❌ Failed to cancel reservation:', cancelResult.error);
        return {
          success: false,
          hadReservation: true,
          error: cancelResult.error
        };
      }
      
    } catch (error) {
      console.error('❌ Error in clearStaleReservation:', error);
      return {
        success: false,
        hadReservation: false,
        error: error.message || 'Failed to clear stale reservation'
      };
    }
  }

  /**
   * Cancel a marketplace listing
   * Uses ICRC37 revoke_token_approvals with mAIner address as memo
   */
  static async cancelListing(mainerAddress: string): Promise<{ success: boolean; transactionId?: bigint; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return marketplaceDisabledError();
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      // Encode mAIner address as blob
      const mainerAddressBlob = new TextEncoder().encode(mainerAddress);
      
      const revokeArgs = [{
        spender: [],
        from_subaccount: [],
        token_id: 0n, // Not used for cancellation
        memo: [mainerAddressBlob],
        created_at_time: []
      }];
      
      console.log('Canceling listing for mAIner:', mainerAddress);
      
      const result = await $store.gameStateCanisterActor.icrc37_revoke_token_approvals(revokeArgs);
      
      console.log('Cancel result:', result);
      
      if (!result || result.length === 0) {
        throw new Error('No response from canister');
      }
      
      // Result is vec opt RevokeTokenApprovalResult, so result[0] is an optional (array)
      const firstOptional = result[0];
      
      if (!firstOptional || firstOptional.length === 0) {
        throw new Error('No result returned from revoke token approvals');
      }
      
      // Unwrap the optional to get the actual result
      const firstResult = firstOptional[0];
      
      if ('Ok' in firstResult) {
        return {
          success: true,
          transactionId: firstResult.Ok
        };
      } else if ('Err' in firstResult) {
        throw new Error(`Cancel failed: ${JSON.stringify(firstResult.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('Error canceling listing:', error);
      return {
        success: false,
        error: error.message || 'Failed to cancel listing'
      };
    }
  }
  
  /**
   * Reserve a mAIner for purchase
   * Step 1 of the buy process
   */
  static async reserveMainer(mainerAddress: string): Promise<{ success: boolean; listing?: MarketplaceListing; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return marketplaceDisabledError();
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      console.log('🔄 Attempting to reserve mAIner:', mainerAddress);
      
      // First, verify the mAIner is actually listed
      const allListingsResult = await this.getAllListings();
      let listing: MarketplaceListing | undefined;
      if (allListingsResult.success && allListingsResult.listings) {
        listing = allListingsResult.listings.find(l => l.address === mainerAddress);
        console.log('🔍 Is mAIner in listings?', !!listing);
        if (!listing) {
          console.error('❌ mAIner not found in listings!');
          throw new Error('mAIner is not currently available for purchase. It may have already been sold.');
        }
        console.log('📋 Listing details:', listing);
      }
      
      // CRITICAL SECURITY CHECK: Verify the seller still owns the mAIner
      // This prevents buying a mAIner that was already sold (stale listing data)
      if (listing) {
        try {
          console.log('🔒 Verifying seller still owns the mAIner...');
          const mainerInfoResult = await $store.gameStateCanisterActor.getMainerAgentCanisterInfo({
            address: mainerAddress
          });
          
          if ('Ok' in mainerInfoResult && mainerInfoResult.Ok) {
            const currentOwner = mainerInfoResult.Ok.ownedBy.toString();
            const listingSeller = listing.listedBy.toString();
            
            console.log('🔍 Current owner:', currentOwner);
            console.log('🔍 Listing seller:', listingSeller);
            
            if (currentOwner !== listingSeller) {
              console.error('❌ OWNERSHIP MISMATCH! mAIner was already sold.');
              console.error(`   Current owner: ${currentOwner}`);
              console.error(`   Listed seller: ${listingSeller}`);
              throw new Error('This mAIner has already been sold to another buyer. Please refresh the page.');
            }
            console.log('✅ Ownership verified - seller still owns the mAIner');
          } else {
            console.warn('⚠️ Could not verify ownership, proceeding with caution');
          }
        } catch (ownershipErr: any) {
          // If it's our ownership mismatch error, re-throw it
          if (ownershipErr.message?.includes('already been sold')) {
            throw ownershipErr;
          }
          console.warn('⚠️ Ownership verification failed (might be old backend):', ownershipErr.message);
        }
      }
      
      // Check if mAIner is stuck in reserved storage (diagnostic)
      try {
        const isInReservedStorage = await $store.gameStateCanisterActor.isMainerReservedOnMarketplaceAdmin(mainerAddress);
        console.log('🔍 Is mAIner in reserved storage?', isInReservedStorage);
        if (isInReservedStorage) {
          console.error('❌ mAIner is stuck in reserved storage! This should not happen.');
          throw new Error('mAIner has a stale reservation. Please try again in 2 minutes or contact support.');
        }
      } catch (err: any) {
        // If it's our ownership error, re-throw it
        if (err.message?.includes('already been sold')) {
          throw err;
        }
        console.log('⚠️ Could not check reserved storage (might be old backend):', err.message);
      }
      
      const result = await $store.gameStateCanisterActor.reserveMarketplaceListedMainer({
        address: mainerAddress
      });
      
      console.log('🔄 Reserve result:', result);
      
      if ('Ok' in result) {
        console.log('✅ Reservation successful!');
        return {
          success: true,
          listing: result.Ok
        };
      } else if ('Err' in result) {
        console.error('❌ Reservation failed:', result.Err);
        throw new Error(`Reservation failed: ${JSON.stringify(result.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('❌ Error reserving mAIner:', error);
      return {
        success: false,
        error: error.message || 'Failed to reserve mAIner'
      };
    }
  }
  
  /**
   * Complete the mAIner purchase
   * Step 3 of the buy process (after ICP approval)
   * Calls icrc37_transfer_from which triggers Game State to:
   * - Transfer approved ICP to itself
   * - Transfer mAIner ownership to buyer
   * - Send ICP to seller (minus platform fee)
   */
  static async completePurchase(
    mainerAddress: string,
    sellerPrincipal: Principal,
    paymentTxId: bigint
  ): Promise<{ success: boolean; transactionId?: bigint; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return marketplaceDisabledError();
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      if (!$store.principal) {
        throw new Error('User not authenticated');
      }
      
      // Encode mAIner address as blob
      const mainerAddressBlob = new TextEncoder().encode(mainerAddress);
      
      const transferArgs = [{
        spender_subaccount: [],
        from: {
          owner: sellerPrincipal,
          subaccount: []
        },
        to: {
          owner: $store.principal,
          subaccount: []
        },
        token_id: paymentTxId, // ICP approval allowance amount
        memo: [mainerAddressBlob],
        created_at_time: []
      }];
      
      console.log('Completing purchase with args:', {
        mainerAddress,
        paymentTxId: paymentTxId.toString(),
        from: sellerPrincipal.toString(),
        to: $store.principal.toString()
      });
      
      let result;
      try {
        result = await $store.gameStateCanisterActor.icrc37_transfer_from(transferArgs);
      } catch (error) {
        console.error('No answer to the purchase call:', error);
        return {
          success: false,
          error: 'No answer was received, so this purchase may have gone through. Check your mAIners and your ICP balance before you buy again.'
        };
      }
      
      console.log('Complete purchase result:', result);
      
      if (!result || result.length === 0) {
        throw new Error('No response from canister');
      }
      
      // Result is vec opt TransferFromResult, so result[0] is an optional (array)
      const firstOptional = result[0];
      
      if (!firstOptional || firstOptional.length === 0) {
        throw new Error('No result returned from transfer_from');
      }
      
      // Unwrap the optional to get the actual result
      const firstResult = firstOptional[0];
      
      if ('Ok' in firstResult) {
        return {
          success: true,
          transactionId: firstResult.Ok
        };
      } else if ('Err' in firstResult) {
        throw new Error(`Purchase completion failed: ${JSON.stringify(firstResult.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('Error completing purchase:', error);
      return {
        success: false,
        error: error.message || 'Failed to complete purchase'
      };
    }
  }
  
  /**
   * Get all marketplace listings
   */
  static async getAllListings(): Promise<{ success: boolean; listings?: any[]; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return { ...marketplaceDisabledError(), listings: [] };
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      const result = await $store.gameStateCanisterActor.getMarketplaceMainerListings();
      
      if ('Ok' in result) {
        return {
          success: true,
          listings: result.Ok
        };
      } else if ('Err' in result) {
        throw new Error(`Failed to get listings: ${JSON.stringify(result.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('Error getting listings:', error);
      return {
        success: false,
        error: error.message || 'Failed to get listings'
      };
    }
  }
  
  /**
   * Get user's own marketplace listings
   */
  static async getUserListings(): Promise<{ success: boolean; listings?: any[]; error?: string }> {
    if (!MARKETPLACE_ENABLED) {
      return { ...marketplaceDisabledError(), listings: [] };
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      const result = await $store.gameStateCanisterActor.getUserMarketplaceMainerListings();
      
      if ('Ok' in result) {
        return {
          success: true,
          listings: result.Ok
        };
      } else if ('Err' in result) {
        throw new Error(`Failed to get user listings: ${JSON.stringify(result.Err)}`);
      } else {
        throw new Error('Unknown response format');
      }
      
    } catch (error) {
      console.error('Error getting user listings:', error);
      return {
        success: false,
        error: error.message || 'Failed to get user listings'
      };
    }
  }
  
  /**
   * Get marketplace statistics
   */
  static async getMarketplaceStats(): Promise<{
    success: boolean;
    stats?: { totalListings: number; totalSales: number; totalVolume: string; activeTraders: number };
    error?: string;
  }> {
    if (!MARKETPLACE_ENABLED) {
      return marketplaceDisabledError();
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }

      const actor = $store.gameStateCanisterActor;
      
      // Sales stats + live listing count in parallel.
      // Active listings must come from marketplace listings — icrc7_total_supply
      // is NFT supply and stays 0 even when mAIners are listed for sale.
      const [salesStats, listingsResult] = await Promise.all([
        actor.getMarketplaceSalesStats(),
        actor.getMarketplaceMainerListings(),
      ]);

      let totalListings = 0;
      if (listingsResult && typeof listingsResult === 'object' && 'Ok' in listingsResult) {
        totalListings = Array.isArray(listingsResult.Ok) ? listingsResult.Ok.length : 0;
      } else if (listingsResult && typeof listingsResult === 'object' && 'Err' in listingsResult) {
        console.warn('getMarketplaceMainerListings failed for stats; falling back to icrc7_total_supply', listingsResult.Err);
        totalListings = Number(await actor.icrc7_total_supply());
      }
      
      // Convert total volume from e8s to ICP
      const totalVolumeICP = (Number(salesStats.totalVolumeE8S) / 100_000_000).toFixed(2);
      
      // Use uniqueTraders which is properly deduplicated on the backend
      // (users who are both buyers AND sellers are counted only once)
      const totalTraders = Number(salesStats.uniqueTraders);
      
      return {
        success: true,
        stats: {
          totalListings,
          totalSales: Number(salesStats.totalSales),
          totalVolume: totalVolumeICP,
          activeTraders: totalTraders
        }
      };
      
    } catch (error) {
      console.error('Error getting marketplace stats:', error);
      return {
        success: false,
        error: error.message || 'Failed to get marketplace stats'
      };
    }
  }

  /**
   * Get user's marketplace transaction history (buys and sells)
   */
  static async getUserTransactionHistory(): Promise<{
    success: boolean;
    purchases?: MarketplaceTransaction[];
    sales?: MarketplaceTransaction[];
    error?: string;
  }> {
    if (!MARKETPLACE_ENABLED) {
      return { ...marketplaceDisabledError(), purchases: [], sales: [] };
    }

    try {
      const $store = get(store);
      
      if (!$store.gameStateCanisterActor) {
        throw new Error('Game State canister not initialized');
      }
      
      if (!$store.isAuthed) {
        throw new Error('User not authenticated');
      }
      
      const result = await $store.gameStateCanisterActor.getUserMarketplaceTransactionHistory();
      
      if ('Ok' in result) {
        const mapTransaction = (sale: any): MarketplaceTransaction => ({
          mainerAddress: sale.mainerAddress,
          seller: sale.seller.toString(),
          buyer: sale.buyer.toString(),
          priceICP: Number(sale.priceE8S) / 100_000_000,
          priceE8S: Number(sale.priceE8S),
          timestamp: Number(sale.saleTimestamp) / 1_000_000 // Convert ns to ms
        });
        
        return {
          success: true,
          purchases: result.Ok.purchases.map(mapTransaction),
          sales: result.Ok.sales.map(mapTransaction)
        };
      } else {
        throw new Error('Failed to get transaction history');
      }
      
    } catch (error) {
      console.error('Error getting user transaction history:', error);
      return {
        success: false,
        error: error.message || 'Failed to get transaction history'
      };
    }
  }
}

// Types for transaction history
export interface MarketplaceTransaction {
  mainerAddress: string;
  seller: string;
  buyer: string;
  priceICP: number;
  priceE8S: number;
  timestamp: number;
}

