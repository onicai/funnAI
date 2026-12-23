# funnAI - settings in the prd network

This document summarized the settings & how to update them in the prd network

# Setup a development environment
First step is to follow the instructions of the README.md to set up a development environment.

# Controller Access
You must be a controller to be able to call the Admin endpoints of the canisters.

Check whether you are one, or have a current controller add you to the canister whose settings
you change. A controller can install any code, so add no more than you need:

```bash
# From folder: funnAI
NETWORK=prd

scripts/am_i_controller.sh --network $NETWORK --canister-types protocol

dfx canister --network $NETWORK update-settings <canister-id> --add-controller <your-principal>

# To remove it again
dfx canister --network $NETWORK update-settings <canister-id> --remove-controller <your-principal>
```

# FUNNAI reward per challenge

```bash
# From folder: funnAI
NETWORK=prd

dfx canister call game_state_canister getRewardPerChallengeAdmin --network $NETWORK

dfx canister call game_state_canister setRewardPerChallengeAdmin '100000000000' --network $NETWORK
```

# GameState Settings for subnets

Compare to subnet allocations in this spreadsheet:
https://docs.google.com/spreadsheets/d/1KeyylEYVs3cQvYXOc9RS0q5eWd_vWIW1UVycfDEIkBk/edit?gid=0#gid=0

```bash
# From folder: funnAI
NETWORK=prd
# Verify the subnets are set correctly
dfx canister --network $NETWORK call game_state_canister getSubnetsAdmin

# Set them if not correct
source scripts/canister_ids-$NETWORK.env
SUBNETSACTRL=$SUBNET_0_1
SUBNETSSCTRL=$SUBNET_0_1
SUBNETSSLLM=$SUBNET_2_1
# Set the SubnetIds in the GameState canister
dfx canister --network $NETWORK call game_state_canister setSubnetsAdmin "(record {subnetShareAgentCtrl = \"$SUBNETSACTRL\"; subnetShareServiceCtrl = \"$SUBNETSSCTRL\"; subnetShareServiceLlm = \"$SUBNETSSLLM\" })"

```

# GameState Thresholds

```bash
# From folder: funnAI
NETWORK=prd

dfx canister call game_state_canister getGameStateThresholdsAdmin --output json --network $NETWORK 

dfx canister call game_state_canister setGameStateThresholdsAdmin '( record {
        thresholdArchiveClosedChallenges = 140 : nat;
        thresholdMaxOpenChallenges = 7 : nat;
        thresholdMaxOpenSubmissions = 140 : nat;
        thresholdScoredResponsesPerChallenge = 27 : nat;
    }
)' --network $NETWORK
```

# The CyclesFlow variables (Fees & Costs)

```bash
# Update the CyclesFlow variables if needed: 
# - dailySubmissionsAllShare = 6 * 24 = 144  (6 per hour)
# - dailySubmissionsAllShare = dailyChallenges * thresholdScoredResponsesPerChallenge
#                            = 144 * 33 = 4,752
# - dailySubmissionsAllOwn = (TODO for PowerMainer)

# verify current settings
dfx canister --network $NETWORK call game_state_canister getCyclesFlowAdmin | grep dailySubmissionsAllShare

# set the values, which will trigger a recalculation
dfx canister --network $NETWORK call game_state_canister setCyclesFlowAdmin '( record { dailySubmissionsAllShare = opt (4752 : nat);})'

# protocolOperationFeesCut is also the marketplace's fee. The website shows it to sellers from its own constant,
# PROTOCOL_FEE_PERCENT in src/funnai_frontend/helpers/config/marketplaceFees.ts: change both, and deploy the website.
```

# mAIner burn rates

Get & set the values with the GameState canister:

```bash
    # from folder: funnAI
    dfx canister --network $NETWORK call game_state_canister getCyclesBurnRate '( variant {Low} )'
    dfx canister --network $NETWORK call game_state_canister getCyclesBurnRate '( variant {Mid} )'
    dfx canister --network $NETWORK call game_state_canister getCyclesBurnRate '( variant {High} )'
    dfx canister --network $NETWORK call game_state_canister getCyclesBurnRate '( variant {VeryHigh} )'

    dfx canister --network $NETWORK call game_state_canister setCyclesBurnRateAdmin '( record {cyclesBurnRateDefault = variant {Low}     ; cyclesBurnRate = record { cycles = 1_000_000_000_000 : nat; timeInterval = variant { Daily }; } } )'
    dfx canister --network $NETWORK call game_state_canister setCyclesBurnRateAdmin '( record {cyclesBurnRateDefault = variant {Mid}     ; cyclesBurnRate = record { cycles = 2_000_000_000_000 : nat; timeInterval = variant { Daily }; } } )'
    dfx canister --network $NETWORK call game_state_canister setCyclesBurnRateAdmin '( record {cyclesBurnRateDefault = variant {High}    ; cyclesBurnRate = record { cycles = 4_000_000_000_000 : nat; timeInterval = variant { Daily }; } } )'
    dfx canister --network $NETWORK call game_state_canister setCyclesBurnRateAdmin '( record {cyclesBurnRateDefault = variant {VeryHigh}; cyclesBurnRate = record { cycles = 6_000_000_000_000 : nat; timeInterval = variant { Daily }; } } )'
```

To test it out on a mAIner, do the following:

```bash
    # Update the AgentSettings: Low, Mid, High, VeryHigh
    dfx canister --network $NETWORK call <canister-id> updateAgentSettings '(record {cyclesBurnRate = variant {Mid}; })'

    # Check the new timer settings
    dfx canister --network $NETWORK call <canister-id> getTimerActionRegularityInSecondsAdmin 
```

The game state setting that impacts the actual timing: `cyclesUsedPerResponse 394_591_568_000`

With this, the timers end up as:

- Low      -> 1 TCycles / day -> 43_200 seconds = Every  12 hours ==>  2 *0.4=0.8 TCycles / day
- Mid      -> 2 TCycles / day -> 17_280 seconds = Every 4.8 hours ==>  5 *0.4=2.0 TCycles / day
- High     -> 4 TCycles / day ->  8_640 seconds = Every 2.5 hours ==> 9.6*0.4=3.8 TCycles / day
- VeryHigh -> 6 TCycles / day ->  5_760 seconds = Every 1.6 hours ==> 15 *0.4=6.0 TCycles / day


# Challenger, Judge & ShareService timer delays

```bash
# From folder: funnAI
source scripts/canister_ids-prd.env

# Note: These calls will also (re-)start the timers
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    setTimerActionRegularityInSecondsAdmin  '( 300 : nat)' 
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         setTimerActionRegularityInSecondsAdmin  '( 5 : nat)'
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE setTimerAction2RegularityInSecondsAdmin '( 5 : nat)'

# Get the timer regularity 
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    getTimerActionRegularityInSecondsAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         getTimerActionRegularityInSecondsAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getTimerActionRegularityInSecondsAdmin

# Stopping the timers
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    stopTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         stopTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE stopTimerExecutionAdmin

# (Re-)Starting the timers
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    startTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         startTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE startTimerExecutionAdmin
```

# Max number of mAIners & Whitelisting

Also see GameState's Readme.

```bash
dfx canister --network $NETWORK call game_state_canister getPauseProtocolFlag
dfx canister --network $NETWORK call game_state_canister getPauseWhitelistMainerCreationFlag

dfx canister --network $NETWORK call game_state_canister togglePauseProtocolFlagAdmin
dfx canister --network $NETWORK call game_state_canister togglePauseWhitelistMainerCreationFlagAdmin

dfx canister --network $NETWORK call game_state_canister setLimitForCreatingMainerAdmin ...Types.MainerLimitInput...
```

GameState refuses a new mAIner, paid or unlocked, once the number of created mAIners has reached
the limit. A mAIner that is paid but not created yet does not count. The buffer
(`setBufferMainerCreation`) only makes the website stop offering new mAIners that much earlier.

# Minimum payment for a mAIner top-up

The GameState doesn't redeem an ICP payment for a mAIner top-up below this minimum. The default is
0.1 ICP. It holds for the owner of a mAIner and for anyone else who tops it up, not for top-ups with
FUNNAI. The value survives an upgrade.

```bash
# From folder: funnAI
NETWORK=prd

dfx canister --network $NETWORK call --query game_state_canister getMinimumMainerTopUp

# In e8s: 0.1 ICP
dfx canister --network $NETWORK call game_state_canister setMinimumMainerTopUpAdmin '(10_000_000 : nat)'

# On testing, where top-ups are 0.01 ICP
dfx canister --network testing call game_state_canister setMinimumMainerTopUpAdmin '(1_000_000 : nat)'
```

The website has its own minimum, `MIN_AMOUNT` in `src/funnai_frontend/helpers/config/topUpConfig.ts`.
Before you raise the minimum of the GameState above it, change both and deploy the website first.

A payment below the minimum stays in the GameState and is not marked as used:

- When the owner paid, an admin can still complete it with `completeTopUpCyclesForMainerAgentAdmin`,
  which has no minimum.
- When someone else paid, lower the minimum, call `topUpCyclesForAnyMainerAgent` with the block, and
  set the minimum back.
