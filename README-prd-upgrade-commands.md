
# Set NETWORK environment variable

```bash
# Maintainer development principals (same for all networks). 
DEV1=chfec-vmrjj-vsmhw-uiolc-dpldl-ujifg-k6aph-pwccq-jfwii-nezv4-2ae
DEV2=cda4n-7jjpo-s4eus-yjvy7-o6qjc-vrueo-xd2hh-lh5v2-k7fpf-hwu5o-yqe

# One of these... (note: it does not work for 'demo')
NETWORK=prd
NETWORK=testing
NETWORK=development

echo " "
echo "Using network type: $NETWORK"

source scripts/canister_ids-$NETWORK.env
source scripts/canister_ids_mainers-$NETWORK.env

# Check status of some canisters
echo -n "SUBNET_0_1_GAMESTATE           = $SUBNET_0_1_GAMESTATE - "; dfx canister --network $NETWORK status $SUBNET_0_1_GAMESTATE | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_MAINER_CREATOR      = $SUBNET_0_1_MAINER_CREATOR - "; dfx canister --network $NETWORK status $SUBNET_0_1_MAINER_CREATOR | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_CHALLENGER          = $SUBNET_0_1_CHALLENGER - "; dfx canister --network $NETWORK status $SUBNET_0_1_CHALLENGER | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_JUDGE               = $SUBNET_0_1_JUDGE - "; dfx canister --network $NETWORK status $SUBNET_0_1_JUDGE | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_SHARE_SERVICE       = $SUBNET_0_1_SHARE_SERVICE - "; dfx canister --network $NETWORK status $SUBNET_0_1_SHARE_SERVICE | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_BACKEND             = $SUBNET_0_1_BACKEND - "; dfx canister --network $NETWORK status $SUBNET_0_1_BACKEND | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_1_FRONTEND            = $SUBNET_0_1_FRONTEND - "; dfx canister --network $NETWORK status $SUBNET_0_1_FRONTEND | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_0_2_API                 = $SUBNET_0_2_API - "; dfx canister --network $NETWORK status $SUBNET_0_2_API | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_1_1_CHALLENGER_LLM_0    = $SUBNET_1_1_CHALLENGER_LLM_0 - "; dfx canister --network $NETWORK status $SUBNET_1_1_CHALLENGER_LLM_0 | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_1_1_JUDGE_LLM_0         = $SUBNET_1_1_JUDGE_LLM_0 - "; dfx canister --network $NETWORK status $SUBNET_1_1_JUDGE_LLM_0 | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "SUBNET_2_1_SHARE_SERVICE_LLM_0 = $SUBNET_2_1_SHARE_SERVICE_LLM_0 - "; dfx canister --network $NETWORK status $SUBNET_2_1_SHARE_SERVICE_LLM_0 | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "MAINER_SHARE_AGENT_0000        = $MAINER_SHARE_AGENT_0000 - "; dfx canister --network $NETWORK status $MAINER_SHARE_AGENT_0000 | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
echo -n "MAINER_SHARE_AGENT_0001        = $MAINER_SHARE_AGENT_0001 - "; dfx canister --network $NETWORK status $MAINER_SHARE_AGENT_0001 | grep -E "(Status|Balance)" | tr '\n' ' ' | sed 's/  */ /g'; echo
```

# Which upgrades need a protocol pause

| Canister                                                                                     | Pause?  | Before the upgrade                                                                 | Why                                                                                                                                               |
| -------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GameState](#upgrade-the-gamestate)                                                          | **Yes** | Close the marketplace and wait 5 minutes; pause the protocol                       | Every other protocol canister depends on it, and the website checks the pause before it takes a payment                                           |
| [ShareService controller](#upgrade-the-shareservice)                                         | **Yes** | Pause the protocol; check that the sale of new mAIners is closed                   | To be on the safe side: during a pause, mAIners get no challenges, so they send no requests and pay no cycles for them                            |
| [Judge](#upgrade-the-judge)                                                                  | **Yes** | Pause the protocol                                                                 | To be on the safe side: an answer that is being scored when the Judge stops is lost for good                                                      |
| [Token Ledger (FUNNAI)](https://github.com/onicai/PoAIW/blob/main/src/TokenLedger/README.md) | **Yes** | Pause the protocol                                                                 | No rewards have to wait in the [list of unpaid rewards](#rewards-that-were-not-paid); the website takes no FUNNAI that the GameState cannot check |
| [mAInerCreator](#upgrade-the-mainercreator)                                                  | No      | Close the sale of new mAIners and the marketplace                                  | A marketplace purchase during the stop fails, and the buyer pays two ledger fees                                                                  |
| [LLMs](#upgrade-an-existing-llm)                                                             | No      | One LLM at a time; prove the first one. Going back to before v0.23.0 needs a pause | The script takes the LLM away from its controller first, and the other LLMs carry on                                                              |
| [Challenger](#upgrade-the-challenger)                                                        | No      | Stop its timer and wait until its running work is finished                         | No canister calls it                                                                                                                              |
| [Treasury](#upgrade-the-treasury-canister)                                                   | No      | Check that the ICP to FUNNAI conversion is off                                     | ICP still arrives in its account while it is stopped; only a notification fails, and nothing uses the list that it fills                          |
| [Api](#upgrade-the-api-canister)                                                             | No      | Avoid 00:00 UTC, when it computes the daily metric                                 | Only the website reads it                                                                                                                         |
| [mAIners](#upgrade-the-mainers)                                                              | No      | Close the marketplace                                                              | Each mAIner is offline only briefly and loses one answer at most                                                                                  |
| [ArchiveChallenges](#upgrade-the-archivechallenges-canister)                                 | No      | Nothing                                                                            | The GameState keeps the data and tries again                                                                                                      |
| [ckSigner](#upgrade-the-cksigner-canister)                                                   | No      | Nothing                                                                            | Nothing in funnAI calls it; outside users may have to retry                                                                                       |
| [Backend](#upgrade-the-funnai_backend)                                                       | No      | Nothing                                                                            | It holds only login logs, chat settings and top-up records                                                                                        |
| [Frontend](#upgrade-the-funnai_frontend)                                                     | No      | Nothing                                                                            | No canister depends on it                                                                                                                         |
| [Token Index](https://github.com/onicai/PoAIW/blob/main/src/TokenIndex/README.md)            | No      | Nothing                                                                            | Only the token history and the burn count wait                                                                                                    |

**Pause the protocol** means this whole procedure:

1. [Stop the timers](#stop-timers-of-protocol-canisters) of the Challenger, the ShareService and the
   Judge, and wait until their running work is finished.
2. [Turn on the pause flag](#pause-protocol) in the GameState.
3. Upgrade. Several canisters that need a pause can share one pause.
4. [Turn off the pause flag](#un-pause-protocol).
5. [Start the timers](#start-timers-of-protocol-canisters) again, and the
   [send-cycles timers](#cycle-capping-start-the-send-cycles-drain-timers) of the upgraded controllers.

Never turn on the pause flag while work is still running: the GameState then refuses the calls that
finish it, and that work is lost.

# Deploy from a GitHub release

The protocol canisters, the backend and the prd website are deployed from the files of a GitHub release.
CI builds these files; build nothing yourself. PoAIW and funnAI each have their own releases and numbering.

The order:

1. Merge the change.
2. [Make a release](#make-a-release).
3. Follow the section of the canister. It refers to the shared steps below for the download and the checks.
4. [Record the deploy](#record-the-deploy).

The commands in this document name no identity. How to pass the deploy identity is in [CLAUDE.md](CLAUDE.md),
section "Calls to the canisters".

The [LLMs](#deploy-or-upgrade-llms), the [token ledger](https://github.com/onicai/PoAIW/blob/main/src/TokenLedger/README.md)
and the [token index](https://github.com/onicai/PoAIW/blob/main/src/TokenIndex/README.md) come from other releases.

## Make a release

Pushing a `release-N` tag makes CI build the files and publish the release. Tag only a merged commit of the
main branch, which is `main` in PoAIW and `master` in funnAI: CI refuses another one. Skip this step when the
release already exists.

```bash
# From folder: PoAIW for a protocol canister, funnAI for the backend or the website

# get all the current tags, with their commit sha & description
git fetch --tags origin
git tag -l --format='%(refname:short) -> %(if)%(*objectname)%(then)%(*objectname:short)%(else)%(objectname:short)%(end) %(contents:subject)'

# add the tag, as in this example
RELEASE=release-22       # increment
RELEASE_SHA=a493db1      # the merged commit; get with `git log --oneline -5 origin/main` (funnAI: origin/master)
RELEASE_MESSAGE="Release 22: Treasury liquidity endpoints"
git tag -a $RELEASE $RELEASE_SHA -m "$RELEASE_MESSAGE"

# push it to github
git push origin $RELEASE

# Wait until CI is done, about 10 minutes. Expect: completed  success
gh run list --branch $RELEASE --limit 1
```

## Download and check the files

First set `RELEASE_REPO`, `RELEASE`, `RELEASE_DIR`, `NAME` and `CANISTER` as the section of the canister says.

```bash
# Expect the commit that you want to deploy
gh release view $RELEASE --repo $RELEASE_REPO --json body --jq .body | head -1

gh release download $RELEASE --repo $RELEASE_REPO --dir $RELEASE_DIR --clobber --pattern "$NAME.*" --pattern SHA256SUMS

# Expect OK for the .wasm, the .did and the .most file. Otherwise STOP.
(cd $RELEASE_DIR && shasum -a 256 --ignore-missing -c SHA256SUMS)
```

## Check the compatibility

Check that the new wasm upgrades without a migration and keeps the interface backward compatible.

```bash
# The deployed stable-types metadata is only readable by a controller.
mkdir -p $RELEASE_DIR/deployed-$NETWORK
dfx canister --network $NETWORK metadata $CANISTER motoko:stable-types > $RELEASE_DIR/deployed-$NETWORK/$NAME.most
dfx canister --network $NETWORK metadata $CANISTER candid:service > $RELEASE_DIR/deployed-$NETWORK/$NAME.did
"$(dfx cache show)/moc" --stable-compatible $RELEASE_DIR/deployed-$NETWORK/$NAME.most $RELEASE_DIR/$NAME.most && echo "STABLE-COMPATIBLE"
didc check $RELEASE_DIR/$NAME.did $RELEASE_DIR/deployed-$NETWORK/$NAME.did && echo "CANDID-COMPATIBLE"
# -> Both must print. Otherwise STOP: the upgrade would need a migration or break callers.
```

## Compare the module hash

After the install:

```bash
# Expect the same hash twice; dfx prints it with 0x in front. Right after the install, a node can still give the
# old one: read it again then. Otherwise STOP.
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm
```

## Record the deploy

After a deploy to prd, update [WASM-HASHES.md](WASM-HASHES.md) through a PR: the row of the canister (source
commit, release, deploy date and module hash), its commit in the source table and the build steps, and the status
text at the top.

# Security vulnerabilities

This covers both repos, PoAIW and funnAI.

A flaw in a **released** version, or in one that runs on prd, that lets someone do what they should not gets a GitHub
security advisory, for which we request a CVE, however it was found: by a review, a scan, a test, a player or a report
through [SECURITY.md](SECURITY.md). A flaw that was in neither, hardening without a real attack, and what SECURITY.md
leaves out get none.

Until the advisory is published, the flaw stays private: no pull request, commit message, branch name, issue, release
note or public comment says what it is or how to use it. Where a pull request lists what its reviews found, leave it
out and record it in the draft advisory. If it becomes public anyway, for instance in a bot's comment, tell the
maintainer at once: protect the players as in step 1, deploy the fix, then publish the advisory.

An AI agent asks the maintainer before each CVE request, each report to another project, the first public push of a
fix, and each publication of an advisory. Calls to the canisters need the approvals of [CLAUDE.md](CLAUDE.md) as
always.

1. **Protect the players.** When tokens may be at risk, do this first, before the flaw is confirmed: propose to the
   maintainer what to close until the fix is deployed. Look in the code what the flaw reaches, because each switch
   covers only a part. A [protocol pause](#which-upgrades-need-a-protocol-pause) does not stop marketplace sales,
   which have their [own switch](#the-marketplace-switch). For a flaw in another canister, use that canister's switch,
   or propose to stop the canister. Stop the GameState only when its pause flag and marketplace switch do not block
   the attack, and set both first, so that it comes back closed. During an attack, the maintainer can turn on the
   [pause flag](#pause-protocol) at once, without stopping the timers first: running work is then lost. The call is a
   toggle, so read the flag before and after it. In public, say only that it is maintenance.
2. **Confirm it.** Reproduce it on a local network on your own machine, not in public CI and never on a mainnet
   network. Find the first release that has it. A published CVE cannot be taken back, only marked as rejected.
3. **Draft the advisory** in the repo that has the flaw, under Security > Advisories > New draft security advisory.
   Fill in the affected releases, the severity (CVSS), the impact and a workaround if there is one. For a flaw in our
   own code, click "Request CVE": the draft stays private, and GitHub usually answers within 72 hours. Do not hold the
   fix for the answer. If GitHub gives no CVE, publish the advisory without one. For a flaw in a dependency, such as
   llama_cpp_canister, report it to its project in private; that project requests the CVE, and our advisory gives its
   number. Agree with it when our fix may go public; when it does not answer, or has no private channel, the
   maintainer decides that, and who requests the CVE.
4. **Fix it in private**, with a regression test: in local clones, or in the temporary private fork that the advisory
   offers. CI does not run there, so the fix still needs a public pull request, in neutral words. The fix and its test
   show how to attack, and the canisters stay open to it until the upgrade. So push nothing to a public repository, no
   branch, CI run or pull request, until all of this is true:
   - The reviews are clean.
   - For a Motoko canister: the regression test and the canister's smoke tests pass on a local network, for the
     GameState also `make test-payments`.
   - For a Motoko canister: a local build of the fix passes [Check the compatibility](#check-the-compatibility)
     against the deployed canister. This build is only for the check: deploy the wasm of the release.
   - For the website, a script or an LLM canister: the fix is tested locally in the way that fits it.
   - What step 1 closed is still closed.
   - Everything else that the release ships is merged, so that the fix is its last change.
   - The maintainer has switched CodeRabbit off for the repo, in the repository access of its GitHub App, so that it
     does not describe the flaw. Do not use `@coderabbitai ignore` instead: anyone who watches the repo would see
     which pull request fixes a flaw.
   - The maintainer is ready to merge, release and deploy right after each other.
5. **Release and deploy it** with the steps of [Deploy from a GitHub release](#deploy-from-a-github-release) and the
   section of the canister. The release message does not say how the flaw works. What step 1 closed stays closed until
   every affected canister on prd runs the fix or is protected in another way; then open again only what was open
   before step 1. This goes before the pause steps in the section of the canister: when the pause flag is already on,
   do not toggle it, but do stop the timers and wait for running work before the upgrade. A canister that step 1
   stopped answers no calls and has no running work: leave out the steps before its upgrade that call it. For the
   GameState and the Treasury, that includes the comparison of the state. The maintainers [do not control the
   ShareAgents](#controllers-of-the-shareagents), so a flaw in them may have no upgrade path: before anything goes
   public, the maintainer decides whether another canister, such as the GameState, can block the attack.
6. **Publish the advisory** once every affected canister on prd runs the fix or is protected in another way. When one
   can be neither upgraded nor protected, the maintainer decides when to publish. For a dependency's flaw, wait also
   until its project has published it or agrees, or, when it does not answer, until the maintainer decides. Set the
   fixed release first. Tell anyone who runs their own copy to upgrade. Then add the advisory's link and its CVE to
   the description of the GitHub release, and switch CodeRabbit on again.

# stop timers of protocol canisters

In this order:

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_CHALLENGER
echo $SUBNET_0_1_SHARE_SERVICE
echo $SUBNET_0_1_JUDGE

# 1. Challenger
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    stopTimerExecutionAdmin
# Wait until it no longer generates a challenge: expect flag = false
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    getIsGeneratingChallengeFlag

# 2. ShareService
# Wait until its queue is empty: expect Ok = vec {}. Only its timer empties the queue, so stop the timer after that.
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getChallengeQueueAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE stopTimerExecutionAdmin
# Wait until every "calling respondToChallengeDoIt_" is followed by a "returned from addChallengeResponseToShareAgent"
# or an error. A job usually takes less than 2 minutes. Then wait 1 more minute, for the mAIner to submit the answer.
# On prd the log can reach back less than 1 minute, so no lines does not mean no running work: watch it for 4 minutes.
dfx canister --network $NETWORK logs $SUBNET_0_1_SHARE_SERVICE | grep -E "calling respondToChallengeDoIt_|returned from addChallengeResponseToShareAgent|threw|processRespondingToChallenge error" | cut -c1-200 | tail

# 3. Judge
# Answers that are not scored yet wait safely in the GameState.
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         stopTimerExecutionAdmin
# Wait until it no longer takes answers from the GameState: expect "isProcessingSubmissions: false"
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         getIsProcessingSubmissionsAdmin
# Then wait until every "calling judgeChallengeResponseDoIt_" is followed by a "returned from addScoredResponse"
# or an error. A job usually takes 1 to 2 minutes, and can take 4. If the call to the LLM itself fails, no such line
# follows: 10 minutes after its start, count the job as ended.
# This log is short too, about 90 seconds on prd: a job can still run after its start has left the log. So read it
# again and again from the stop on, and wait 10 minutes after isProcessingSubmissions is false, unless you saw every
# started job end.
dfx canister --network $NETWORK logs $SUBNET_0_1_JUDGE | grep -E "calling judgeChallengeResponseDoIt_|returned from addScoredResponse|processSubmission error" | cut -c1-200 | tail

# -> pause is next step
```

# pause protocol

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_GAMESTATE
# check if it is already paused
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getPauseProtocolFlag

# then toggle it
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE togglePauseProtocolFlagAdmin
```

# upgrade the GameState

> **Before the upgrade:** close the [marketplace](#the-marketplace-switch) and wait 5 minutes, because a pause does
> not stop its sales. Then [pause the protocol](#which-upgrades-need-a-protocol-pause). Open the marketplace again
> after the pause, if it was open.
>
> **The first upgrade to release-27 or later:** deploy the website of the same round first. It refuses a token swap
> that gives less than the [minimum top-up](README-prd-settings.md#minimum-payment-for-a-mainer-top-up) before the
> swap is made. With the older website, the player pays, and an admin has to complete the top-up.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_GAMESTATE

# from folder: PoAIW/src/GameState
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=game_state_canister
CANISTER=$SUBNET_0_1_GAMESTATE
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
STATE_DIR=/tmp/gamestate-upgrade-$NETWORK-$(date +%Y%m%d-%H%M)
mkdir -p $STATE_DIR/before $STATE_DIR/after

# Save the state before the upgrade: every query method without arguments.
# The protocol is paused and the timers are stopped, so the state should not change by itself.
perl -0777 -ne 'while(/^\s*(\w+)\s*:\s*\(\s*\)\s*->\s*(\((?:[^()]++|(?2))*\))\s*(?:composite_)?query\s*;/mg){print "$1\n"}' $RELEASE_DIR/deployed-$NETWORK/game_state_canister.did > $STATE_DIR/methods.txt
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE $m '()' > $STATE_DIR/before/$m.txt 2>&1; done
ls $STATE_DIR/before | wc -l

dfx canister --network $NETWORK stop $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_GAMESTATE
# -> Note the Snapshot ID, for a roll back. See "Roll back the GameState".

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/game_state_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_GAMESTATE

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the GameState canister back up
dfx canister --network $NETWORK start  $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK status $SUBNET_0_1_GAMESTATE     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE health

# verify that it is still paused
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getPauseProtocolFlag

# Compare the state with before the upgrade. Expect no differences.
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE $m '()' > $STATE_DIR/after/$m.txt 2>&1; done
diff -r $STATE_DIR/before $STATE_DIR/after && echo "STATE IDENTICAL"
# -> An answer that says "is stopped" came from a node that had not seen the start yet: run the loop and the diff again.
# -> If anything differs that the release didn't intend: roll back, see "Roll back the GameState".
# -> On prd, getScoredChallengesAdmin and getSubmissionsAdmin fail before and after, because their answer is
#    too large. Several lists, such as getAllMainerAgentsAdmin, getOpenSubmissionsAdmin and
#    getCurrentChallengesAdmin, can come back in another order: compare their entries, not the order.
# -> getAutoTopupAdmin: timerActive is false after the upgrade, because the timer does not survive it. If the
#    timer ran during the pause, lastRunAt, running and log may differ too. That is expected; its interval and
#    targets must not.
# -> The upgrade stopped the auto top-up timer. Start it again with the other timers, after the pause:
#    see "start timers of protocol canisters".

# Clear orphaned marketplace reservations.
#
# marketplaceReservationTimers is `transient` (GameState/src/Main.mo), so every
# GameState upgrade kills the expiry timer of any pending reservation. The entry
# survives in marketplaceReservedMainerAgentsStorage with nothing left to expire it,
# which silently blocks that mAIner from ever being sold.
#
# Call this unconditionally after every GameState upgrade. It is controller-only and
# idempotent: it walks all reservations, cancels their timers, returns each mAIner to
# the listings, and reports how many it cleared. With none pending it clears 0.
# It skips a mAIner that is being bought at that moment; that purchase ends its own reservation.
#
# There is no admin endpoint to enumerate reservations first
# (getUserMarketplaceReservation is per-caller only), so clearing blind is correct.
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE clearMarketplaceReservationsAdmin

# Update the mAIner wasm-hash?
# -> NOT HERE. See "Update the official mAIner wasm hash" at the end of the
#    "Upgrade the mAIners" section. Deriving it here would record the hash of a
#    mAIner that has not been upgraded yet.

# The marketplace switch keeps its value through an upgrade. The first upgrade to release-24 or later starts
# with the marketplace closed, as on prd and testing on 2026-12-22. See "The marketplace switch".
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getMarketplaceOpenFlag

# The minimum payment for a mAIner top-up keeps its value too. The first upgrade to release-27 or later starts
# with 0.1 ICP. On testing, set it to 0.01 ICP: see "Minimum payment for a mAIner top-up" in README-prd-settings.md.
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getMinimumMainerTopUp

# If needed, initialize the openSubmissionsQueue. 
# -> Tyically not needed. Was created during introduction of new openSubmissionsQueue
# -> Needed if getNumOpenSubmissionsAdmin > 0 , while getNumOpenSubmissionsForOpenChallengesAdmin = 0
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE initializeOpenSubmissionsQueueAdmin

dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getNumOpenSubmissionsAdmin
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getOpenSubmissionsAdmin

dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getNumOpenSubmissionsForOpenChallengesAdmin
dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getOpenSubmissionsForOpenChallengesAdmin

dfx canister --network $NETWORK call   $SUBNET_0_1_GAMESTATE getOpenSubmissionsQueueSizeAdmin

# Update the protocol thresholds, if needed.
dfx canister --network $NETWORK call game_state_canister getGameStateThresholdsAdmin

dfx canister --network $NETWORK call game_state_canister setGameStateThresholdsAdmin '( record {
        thresholdArchiveClosedChallenges = 140 : nat;
        thresholdMaxOpenChallenges = 7 : nat;
        thresholdMaxOpenSubmissions = 140 : nat;
        thresholdScoredResponsesPerChallenge = 27 : nat;
    }
)'

# Update the CyclesFlow variables if needed: 
# - dailySubmissionsAllShare = 6 * 24 = 144  (6 per hour)
# - dailySubmissionsAllShare = dailyChallenges * thresholdScoredResponsesPerChallenge
#                            = 144 * 33 = 4,752
# - dailySubmissionsAllOwn = (TODO for PowerMainer)

# verify current settings
dfx canister --network $NETWORK call game_state_canister getCyclesFlowAdmin | grep dailySubmissionsAllShare

# set the values, which will trigger a recalculation
dfx canister --network $NETWORK call game_state_canister setCyclesFlowAdmin '( record { dailySubmissionsAllShare = opt (4752 : nat);})'
```

## The marketplace switch

While the marketplace is closed, the GameState refuses new listings, reservations and purchases before it
takes any ICP. Cancelling a listing or a reservation keeps working. The website does not
read this switch. It has its own flag, `MARKETPLACE_ENABLED` in
`src/funnai_frontend/helpers/config/featureFlags.ts`, which changes with a deploy of the website.

```bash
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getMarketplaceOpenFlag

# Close it. This sets the given value, it does not toggle. Expect Ok
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setMarketplaceOpenAdmin '(false)'

# Open it. Expect Ok
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setMarketplaceOpenAdmin '(true)'
```

Open it only when the protocol is not paused, the mAInerCreator runs and no
[mAIner upgrade](#upgrade-the-mainers) is running. Then turn on the flag of the website.

A buyer needs the price plus two ledger fees (0.0002 ICP) in the account to reserve a mAIner. The GameState looks
again every 30 seconds, and ends the reservation when the ICP is gone. An account can make three reservations per
hour that don't end in a purchase; an upgrade of the GameState starts that count again.

### Purchases that failed

A purchase that fails before the mAIner changes hands refunds the buyer, minus two ledger fees. Once the mAIner
has changed hands, the sale stands, and the seller is paid even if another step fails. What the GameState could
not finish itself is in this list:

```bash
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getMainerTransferFailuresAdmin
```

| `failureReason` starts with                  | What to do                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `Refund to the buyer failed`                 | The buyer is owed the amount in the text                                                         |
| `Failed to send ICP to seller`               | The seller is owed the first amount in the text. The fee stayed in the GameState too             |
| `Unknown if the buyer paid`                  | Find the payment. If there is none, nobody is owed ICP. Otherwise the buyer is owed the refund   |
| `The purchase stopped halfway`               | The same, but if this purchase recorded a sale, the seller is owed the payout instead            |
| `revokeAdminRoleOnMainerCanister failed for` | Nobody is owed ICP. The seller, or the refunded buyer, can still read the mAIner's admin queries |
| `Failed to send the protocol fee`            | Nobody is owed ICP. The fee is still in the GameState, unless it is unknown: see below           |
| `The protocol fee is on its way`             | Normal for some seconds. If it stays, look for the transfer, see below                           |

- The refund is the price minus 0.0001 ICP. The payout is the price minus the protocol fee minus 0.0001 ICP. The
  protocol fee is `protocolOperationFeesCut` percent of the price, with the setting at the time of the purchase.
- A payment has the address of the mAIner as memo, so several purchases of one mAIner share it. Find the payment by
  buyer, price and time as well, just before `failureTimestamp`. Its block must not be the one of another purchase
  that was paid out or refunded.
- This purchase recorded a sale if `getMarketplaceSalesAdmin` (a query) has one of this mAIner to this buyer, between
  the payment and `failureTimestamp`. Who owns the mAIner now says nothing: it can have been sold again.
- A refund has the memo `refund <block of the payment>`, a payout `sale <block of the payment>`.

The GameState has no method that sends a refund or a payout later, so a person pays it from another wallet:

1. Look on the ledger for a transfer to the receiver with that memo and exactly that amount, sent by the GameState
   or by a wallet of the team. Do this also when the text says `Unknown if sent`: it can have arrived although its
   answer was lost. If it is there, nobody is owed anything.
2. Otherwise pay that amount with `icrc1_transfer` and the same memo. The next person who does step 1 then finds it.

After a sale, once the seller is paid, the GameState sends the protocol fee, minus 0.0001 ICP, to the Treasury with
the memo `fee <block of the payment>`. The buyer and the seller do not depend on it. The Treasury gets no
notification of a fee above 10 ICP, so such a fee does not start an ICP to FUNNAI swap of its own.

The fee stays in the GameState when disbursing to the Treasury is off, when it is above 100 ICP, when the ledger
refuses the transfer, when the seller could not be paid, or when the purchase stopped halfway. When the text says
`Unknown if sent` or `on its way`, look for that memo on the ledger first.

A person can send fees that stayed with `disburseIcpToTreasuryAdmin`, while disbursing is on. It sends exactly 10
ICP per call, without a memo, and it does not check what was sent before. So before each call, add up the fees that
stayed, subtract the transfers of 10 ICP without a memo from the GameState to the Treasury since the first of them,
and call it only when at least 10 ICP is left.

Close an entry once nobody is owed anything any more. This sends nothing, and moves the entry to
`getResolvedMainerTransferFailuresAdmin`. The older `resolveMainerTransferFailureAdmin` is a query, so it stores
nothing.

```bash
# Expect Ok. InvalidId: there is no such entry
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE closeMainerTransferFailureAdmin '(record { transactionId = <transactionId> : nat; note = "<what was done>" })' --identity $IDENTITY
```

On prd the list was empty on 2026-12-22, before this version. On another network it can hold entries of release-24
or older. Those mean something else: after `revokeAdminRoleOnMainerCanister failed`, without `for`, or
`removeController failed`, check whether the seller was paid. Their texts have no amount, and their transfers no memo.

## Rewards that were not paid

The GameState records each FUNNAI reward before it sends it, and removes it once the token ledger confirms it.
What did not arrive stays in this list, with the oldest 2,000 shown and the `total` of all:

```bash
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getUnpaidRewardsAdmin --identity $IDENTITY
```

An entry of a few seconds old is normal. Each time a challenge closes, the GameState sends up to 100 of the
waiting rewards again. This does the same right away, and answers how many it started. It mints FUNNAI:

```bash
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE sendUnpaidRewardsAdmin --identity $IDENTITY
```

`sentAt` says whether a reward can have been paid:

| `sentAt`               | Meaning                                                | What to do                                                                      |
| ---------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `null`                 | It was not paid. `lastError` has the ledger's reason   | Fix the reason; it is sent again                                                |
| A time, under 23 h ago | The ledger's answer was lost, so it can have been paid | Nothing: sending it again is safe, because the ledger refuses the same transfer |
| A time, longer ago     | The same, but the ledger no longer recognises it       | It is not sent again by itself. Look on the ledger, then resolve it             |

To resolve rewards, look on the FUNNAI ledger for a mint to `owner` of `amount` with the memo `reward <id>`:

```bash
# It is on the ledger, or was paid in another way. Closes the entries, and sends nothing
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE resolveUnpaidRewardsAdmin '(record { ids = vec { <id> : nat }; isPaid = true; note = "<block>" })' --identity $IDENTITY

# It is not on the ledger. The rewards are sent again, so a mistake here pays twice
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE resolveUnpaidRewardsAdmin '(record { ids = vec { <id> : nat }; isPaid = false; note = "<what you checked>" })' --identity $IDENTITY
```

**After a rollback of the GameState to a snapshot**, rewards that waited in the snapshot and were paid since then
wait again, and the GameState would pay them a second time. Before you start it, compare the unpaid rewards from just
before the snapshot with the ledger. Resolve the paid ones right after the start, while the protocol is paused.

## Team payouts that failed

The team's share of each payment is recorded in the same way. A payout that the ICP ledger refused, that is above
the cap of 100 ICP, or whose answer was lost stays in this list:

```bash
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getFailedTeamPayoutsAdmin --identity $IDENTITY
```

- `Not sent`: the ICP is still in the GameState.
- `Being sent right now`: the GameState waits for the ledger. Leave it alone, however long it takes: it can't be
  closed, and paying it by hand could pay it twice.
- `Unknown if sent`, or `On its way` for more than a minute: look on the ICP ledger for a transfer from the
  GameState to the team wallet with the payment block as memo.

The GameState has no method that sends such a payout later. Once it is settled, close it. That sends nothing:

```bash
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE closeFailedTeamPayoutAdmin '(record { paymentTransactionBlockId = <block> : nat64; note = "<what was done>" })' --identity $IDENTITY

# The rewards and team payouts that were closed
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getClosedPayoutsAdmin --identity $IDENTITY
```

## Cycles for dApps (buyCycles) in the GameState

Check after every GameState upgrade. Details and test scenarios: `PoAIW/src/GameState/README.md`,
section "Cycles for dApps".

```bash
# Cycles sales start paused, and the flag survives upgrades: check the 'paused' field
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE quoteCycles '(10_000_000 : nat)'

# Sales that are not fully settled. Expect none; otherwise finish them with retryCyclesSaleAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesSalesAdmin

# ICP waiting in the cycles-sales subaccount. Expect 0 when there are no unsettled sales
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesSalesBalanceAdmin

dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesRecipientsAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesTopupStats

# A sale only settles fully when both flags are on
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getDisburseFundsToTreasuryFlag
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getDisburseFundsToTeamFlag
```

Enable cycles sales (one time, after the release that introduces `buyCycles`):

```bash
# Whitelist the dApp's canister
DAPP_CANISTER=ne5l7-xiaaa-aaaaj-qsm3q-cai
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE addCyclesRecipientAdmin '(record { recipient = variant { Canister = principal "'$DAPP_CANISTER'" }; name = "<dApp name>" })'

# Limits per sale: default 0.1 - 10 ICP. Change only if needed
# dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setCyclesTopupLimitsAdmin '(record { minE8s = 10_000_000 : nat; maxE8s = 1_000_000_000 : nat })'

# Fetch the ICP/XDR rate, so quoteCycles works
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE refreshIcpXdrRateAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE quoteCycles '(10_000_000 : nat)'

# Test sale while still paused: controllers can buy. See scenario 8 in the GameState README.
# Then check: getCyclesSalesAdmin is empty, getCyclesSalesBalanceAdmin is 0.

# Open cycles sales: expect "pause flag to false"
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE togglePauseCyclesTopupAdmin
```

## Automatic top-ups from the GameState

A GameState timer checks the balance of every target canister at a fixed interval (6 hours on prd) and
sends `topupCycles` from its own balance to each one below `thresholdCycles`. It skips a top-up that
would take the GameState below its `PROTOCOL_CYCLES_BALANCE_BUFFER` plus the cycles it still owes
buyCycles buyers, and logs it as an error. The buffer differs per network: read it with
`getProtocolCyclesBalanceBuffer` (100 T on prd on 2026-12-22). The getter returns cycles, while
`setProtocolCyclesBalanceBuffer` takes trillions of cycles: `100` sets 100 T. A run that hangs for an hour
on a call no longer blocks the next one.
The GameState reads a balance with `canister_status`, so it must be a status viewer (or a controller)
of each target. Status viewers survive upgrades and reinstalls of the target.

The targets, the interval and the log survive an upgrade; the timer does not. Start it again after every
GameState upgrade, in [start timers of protocol canisters](#start-timers-of-protocol-canisters), and check it
with the block below.

```bash
# From the root of the funnAI main clone: a worktree has no .icp-identity
IDENTITY=$(awk 'NF && substr($1,1,1) != "#" {print $1; exit}' .icp-identity)
: ${IDENTITY:?no deploy identity in .icp-identity}

# Canister ids come from the network's env file, not from the shell, which may still hold another network's
target_id() { grep "^$1=" scripts/canister_ids-$NETWORK.env | cut -d'"' -f2; }
GS=$(target_id SUBNET_0_1_GAMESTATE)
: ${GS:?no GameState in canister_ids-$NETWORK.env}

# Expect timerActive = true and the targets below. lastRunAt is in nanoseconds since the epoch; a restarted
# timer first runs one interval after its start, so lastRunAt can be up to two intervals old then.
# The log holds the last 200 top-ups and errors, newest first.
dfx canister --network $NETWORK call $GS getAutoTopupAdmin --identity $IDENTITY
```

Set up the automatic top-ups (one time, after the release that introduces them). The steps change
canister settings and send cycles, so they need the approval that `CLAUDE.md` describes. Run each step
on its own and check its result before the next one. The list is for prd; other networks have fewer
canisters and need their own list.

```bash
# Run the block at the top of this section first: it sets IDENTITY, target_id and GS.
# The targets: canister, threshold and top-up in T cycles.
# The GameState accepts a threshold of at most 25 T and a top-up of at most 5 T. That keeps the Judge, Challenger
# and mAInerCreator below the 40 T above which they send cycles back to the GameState.
AUTO_TOPUP_TARGETS=(
  "SUBNET_0_2_API 10 5"
  "SUBNET_0_1_INDEX 10 5"
  "SUBNET_0_2_ARCHIVE 10 5"
  "SUBNET_0_1_JUDGE 10 5"
  "SUBNET_0_1_CHALLENGER 10 5"
  "SUBNET_0_1_SHARE_SERVICE 10 5"
  "SUBNET_0_1_MAINER_CREATOR 10 5"
  "SUBNET_0_1_BACKEND 10 5"
  "SUBNET_0_1_FRONTEND 10 5"
  "SUBNET_0_1_TOKEN 25 5"
  "SUBNET_0_1_TREASURY 25 5"
  "SUBNET_1_1_CHALLENGER_LLM_0 10 5"
  "SUBNET_1_1_JUDGE_LLM_0 10 5"
  "SUBNET_1_2_JUDGE_LLM_1 10 5"
  "SUBNET_1_3_JUDGE_LLM_2 10 5"
  "SUBNET_1_4_JUDGE_LLM_3 10 5"
  "SUBNET_2_1_SHARE_SERVICE_LLM_0 10 5"
  "SUBNET_2_2_SHARE_SERVICE_LLM_1 10 5"
  "SUBNET_2_3_SHARE_SERVICE_LLM_2 10 5"
  "SUBNET_2_4_SHARE_SERVICE_LLM_3 10 5"
)

```

Step 1: make the GameState a status viewer of each target. This needs icp-cli, with the deploy identity
imported into it: dfx has no status viewers. A target whose status visibility is public needs no viewer.

```bash
for t in "${AUTO_TOPUP_TARGETS[@]}"; do
  read -r var threshold topup <<< "$t"
  id=$(target_id $var)
  [[ -z $id ]] && { echo "STOP: $var is not in canister_ids-$NETWORK.env"; break; }
  vis=$(icp canister status $id -n ic --identity $IDENTITY --json | jq -c '.settings.status_visibility')
  [[ -z $vis ]] && { echo "STOP: no status for $var"; break; }
  if [[ $(jq -r '.type' <<< "$vis") == Public ]]; then
    echo "SKIP $var: status is public"; continue
  fi
  if jq -e --arg gs "$GS" '.value // [] | index($gs)' <<< "$vis" > /dev/null; then
    echo "SKIP $var: the GameState is a status viewer already"; continue
  fi
  icp canister settings update $id --add-status-viewer $GS -n ic --identity $IDENTITY || { echo "STOP at $var"; break; }
done

# Expect AllowedViewers with the GameState in it, or Public, for each target, and no STOP above. Otherwise STOP here.
# Undo: icp canister settings update <id> --remove-status-viewer $GS -n ic --identity $IDENTITY
for t in "${AUTO_TOPUP_TARGETS[@]}"; do
  read -r var threshold topup <<< "$t"
  echo "$var $(icp canister status $(target_id $var) -n ic --identity $IDENTITY --json | jq -c '.settings.status_visibility')"
done
```

Step 2: register the targets.

```bash
for t in "${AUTO_TOPUP_TARGETS[@]}"; do
  read -r var threshold topup <<< "$t"
  id=$(target_id $var)
  [[ -z $id ]] && { echo "STOP: $var is not in canister_ids-$NETWORK.env"; break; }
  dfx canister --network $NETWORK call $GS setAutoTopupTargetAdmin "(record { canisterId = principal \"$id\"; name = \"$var\"; thresholdCycles = ${threshold}_000_000_000_000 : nat; topupCycles = ${topup}_000_000_000_000 : nat })" --identity $IDENTITY | tr -d '\n' | grep -q "Ok = record" || { echo "STOP at $var"; break; }
done

# Expect all 20 targets, and no STOP above. Otherwise STOP here.
# Undo: removeAutoTopupTargetAdmin '(principal "<id>")'
dfx canister --network $NETWORK call $GS getAutoTopupAdmin --identity $IDENTITY
```

Step 3: run once by hand. Expect a record per target with `balanceCycles = opt ...` and `error = null`,
and `sentCycles` above 0 only for the targets below their threshold. "Reading the balance failed" means
that step 1 did not take for that target: STOP and check it.

```bash
dfx canister --network $NETWORK call $GS runAutoTopupAdmin --identity $IDENTITY
```

Step 4: start the timer. The interval defaults to 6 hours (21,600 seconds); change it with
`setAutoTopupIntervalAdmin`, at least 600 seconds. Undo: `stopAutoTopupTimerAdmin`.

```bash
dfx canister --network $NETWORK call $GS startAutoTopupTimerAdmin --identity $IDENTITY
# Expect timerActive = true and intervalSeconds = 21_600
dfx canister --network $NETWORK call $GS getAutoTopupAdmin --identity $IDENTITY
```

To add a canister later, for example a new LLM: put its id in `scripts/canister_ids-$NETWORK.env`, set
`AUTO_TOPUP_TARGETS=("<its variable> 10 5")` with only that canister, and run steps 1 and 2. To change a
threshold or a top-up, call `setAutoTopupTargetAdmin` again with the new values: it replaces the entry.
A top-up is at most 5 T, a threshold at most 25 T, and there are at most 50 targets. A mAIner
can't be a target.

## Roll back the GameState

Only when the upgrade went wrong. Loads the snapshot taken just before the install: the old wasm and
its state. Keep the protocol paused, and check the [rewards that were not paid](#rewards-that-were-not-paid) first:
the ones that waited in the snapshot can have been paid since.

```bash
dfx canister --network $NETWORK snapshot list $SUBNET_0_1_GAMESTATE
SNAPSHOT_ID=<the Snapshot ID noted before the install>
dfx canister --network $NETWORK stop $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_GAMESTATE $SNAPSHOT_ID
dfx canister --network $NETWORK start $SUBNET_0_1_GAMESTATE

# Expect the module hash of the previous release (see WASM-HASHES.md) and the state from before the upgrade
dfx canister --network $NETWORK status $SUBNET_0_1_GAMESTATE | grep -E "Status|Module hash"
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE $m '()' > $STATE_DIR/after/$m.txt 2>&1; done
diff -r $STATE_DIR/before $STATE_DIR/after && echo "STATE IDENTICAL"
```

Once an upgrade is confirmed healthy, delete its snapshot. A snapshot counts toward the freezing reserve.

```bash
dfx canister --network $NETWORK snapshot list $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK snapshot delete $SUBNET_0_1_GAMESTATE <snapshot id>
```

## Update Admin RBAC for GameState

Grant the maintainer principals `#AdminUpdate` so they have admin access without being a controller.

```bash
# verify which principals already have admin roles
dfx canister --network $NETWORK call game_state_canister getAdminRoles
# grant #AdminUpdate to the maintainer principals (dev1, dev2)
dfx canister --network $NETWORK call game_state_canister assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call game_state_canister assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'
# if needed, this is how you revoke permissions for a principal
# dfx canister --network $NETWORK call game_state_canister revokeAdminRole '( "'$DEV1'")'
```

# upgrade the Challenger

> **Before the upgrade:** no protocol pause. Stop its timer and wait until its running work is
> finished: step 1 of [stop timers of protocol canisters](#stop-timers-of-protocol-canisters).

> **After upgrade, re-arm both transient timers** (both are cleared by every
> upgrade): `startTimerExecutionAdmin` (recurring action) and
> `startSendCyclesTimerAdmin` (send-cycles drain). In a full-protocol upgrade
> these are started in the batch sections near the end of this doc — see
> `# start timers of protocol canisters` and
> `# Cycle capping: start the send-cycles drain timers`.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_CHALLENGER

# from folder: PoAIW/src/Challenger
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=challenger_ctrlb_canister
CANISTER=$SUBNET_0_1_CHALLENGER
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_1_CHALLENGER
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_CHALLENGER

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/challenger_ctrlb_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_CHALLENGER

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the Challenger canister back up
# Important
# The IS_GENERATING_CHALLENGE flag is not reset during a stop/start of the canister
# Make sure to call resetIsGeneratingChallengeFlag after start
#
dfx canister --network $NETWORK start  $SUBNET_0_1_CHALLENGER
dfx canister --network $NETWORK call   $SUBNET_0_1_CHALLENGER resetIsGeneratingChallengeFlag
dfx canister --network $NETWORK status $SUBNET_0_1_CHALLENGER     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_CHALLENGER health
dfx canister --network $NETWORK call   $SUBNET_0_1_CHALLENGER getIsGeneratingChallengeFlag

# fill the LLM data storage - No longer needed. Is in stable storage
# -> Run it in case a reinstall is needed
# scripts/register-llms.sh --network $NETWORK

# Verify registered LLMs
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    get_llm_canisters

# Verify timer setting
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER getTimerActionRegularityInSecondsAdmin
```

## Update Admin RBAC for Challenger

Grant the maintainer principals `#AdminUpdate` so they have admin access without
being a controller. One-time per network — the role assignment persists across upgrades.

```bash
# verify which principals already have admin roles
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER getAdminRoles
# grant #AdminUpdate to the maintainer principals (dev1, dev2)
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'
# verify
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER getAdminRoles
# if needed, revoke
# dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER revokeAdminRole '( "'$DEV1'")'
```

# upgrade the ShareService

> **Before the upgrade:** [pause the protocol](#which-upgrades-need-a-protocol-pause), and check that the
> [sale of new mAIners is closed](#close-the-sale-of-new-mainers-and-the-marketplace) and that no mAIner
> upgrade is running, because creating, upgrading or reinstalling a mAIner also calls the ShareService.

> **After upgrade, re-arm both transient timers** (both are cleared by every
> upgrade): `startTimerExecutionAdmin` (recurring action) and
> `startSendCyclesTimerAdmin` (send-cycles drain). In a full-protocol upgrade
> these are started in the batch sections near the end of this doc — see
> `# start timers of protocol canisters` and
> `# Cycle capping: start the send-cycles drain timers`.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_SHARE_SERVICE

# from folder: PoAIW/src/mAIner
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=mainer_canister
CANISTER=$SUBNET_0_1_SHARE_SERVICE
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_1_SHARE_SERVICE
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_SHARE_SERVICE

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/mainer_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_SHARE_SERVICE

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the ShareService canister back up
echo "SUBNET_0_1_SHARE_SERVICE: $SUBNET_0_1_SHARE_SERVICE"
dfx canister --network $NETWORK start  $SUBNET_0_1_SHARE_SERVICE
dfx canister --network $NETWORK status $SUBNET_0_1_SHARE_SERVICE     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_SHARE_SERVICE health

# Verify registered LLMs
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE get_llm_canisters

# Verify timer setting
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getTimerActionRegularityInSecondsAdmin
```

## Update Admin RBAC for ShareService

Grant the Api canister `#AdminQuery` so it can pull the ShareAgent
registry+activity snapshot via `getShareAgentRegistryWithActivityAdmin`.
Required for the on-chain daily-metrics aggregation. One-time per network —
role assignments survive an **upgrade**.

> 🚨 **They do NOT survive a `--mode reinstall`.** A reinstall wipes stable state, and the
> admin roles go with it. Re-run **every** assignment in this section afterwards, including
> the mAInerCreator one below — and then actually read back `getAdminRoles` to confirm.
> A missing role here fails **silently**: the callers that need it swallow the
> `#Err(#Unauthorized)`, so everything reports success while doing nothing.

```bash
# verify which principals already have admin roles
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getAdminRoles

# grant #AdminQuery to the Api canister
echo "$SUBNET_0_2_API"
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE assignAdminRole '( record { "principal" = "'$SUBNET_0_2_API'"; role = variant { AdminQuery }; note = "Daily metrics pull from Api canister" } )'

# grant #AdminUpdate to the maintainer principals (dev1, dev2) for maintenance
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'

# 🚨 REQUIRED, AND EASY TO MISS: grant #AdminUpdate to the mAInerCreator canister.
#
# Every ShareAgent it creates or reinstalls is registered with the ShareService via
# addMainerShareAgentCanister, which is gated on hasAdminRole(caller, #AdminUpdate).
# Without this role the call returns #Err(#Unauthorized) -- and mAInerCreator SWALLOWS
# that error (the `return #Err` is commented out), so the creation reports success while
# the agent is silently absent from the registry and is never given any work.
#
# This bit us in prd on 2026-08-10: the role was missing (presumably lost in an earlier
# ShareService reinstall and never re-added), and every auction mAIner came up inert.
# Verify with getShareAgentRegistryWithActivityAdmin that a newly created mAIner actually
# appears in the registry -- that is the only reliable check, since the error is swallowed.
#
# Assign the ROLE, not controllership -- the role is what the code checks and is narrower.
echo "$SUBNET_0_1_MAINER_CREATOR"
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE assignAdminRole '( record { "principal" = "'$SUBNET_0_1_MAINER_CREATOR'"; role = variant { AdminUpdate }; note = "mAInerCreator: register new ShareAgents" } )'

# verify -- mAInerCreator MUST appear in this list with AdminUpdate
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getAdminRoles

# if needed, revoke
# dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE revokeAdminRole '( "'$SUBNET_0_2_API'")'
```

## reinstall the ShareService

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_SHARE_SERVICE

# from folder: PoAIW/src/mAIner
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=mainer_canister
CANISTER=$SUBNET_0_1_SHARE_SERVICE
```

Then [download and check the files](#download-and-check-the-files). A reinstall wipes the state, so the stable
types need not match.

```bash
dfx canister --network $NETWORK stop $SUBNET_0_1_SHARE_SERVICE
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_SHARE_SERVICE
#
dfx canister install --wasm $RELEASE_DIR/mainer_canister.wasm \
    --network $NETWORK --mode reinstall --wasm-memory-persistence keep \
    $SUBNET_0_1_SHARE_SERVICE

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the ShareService canister back up
echo "SUBNET_0_1_SHARE_SERVICE: $SUBNET_0_1_SHARE_SERVICE"
dfx canister --network $NETWORK start  $SUBNET_0_1_SHARE_SERVICE
dfx canister --network $NETWORK status $SUBNET_0_1_SHARE_SERVICE     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_SHARE_SERVICE health

# Verify timer setting
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getTimerActionRegularityInSecondsAdmin

# register game state
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE setGameStateCanisterId '("'$SUBNET_0_1_GAMESTATE'")'
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getGameStateCanisterId

# register the LLMs
# from folder: PoAIW/src/mAIner
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE get_llm_canisters
# register every LLM with the ShareService with this command
CANISTER_ID_LLM=...
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE add_llm_canister '(record { canister_id = "'$CANISTER_ID_LLM'" })'

# register all the ShareAgent mAIners, by upgrading them via GameState > mAInerCreator
# -> This will take care of all proper registrations
# Close the marketplace first: see "Upgrade the mAIners"
MAINER=...
# snapshot
dfx canister --network $NETWORK stop $MAINER
dfx canister --network $NETWORK snapshot create $MAINER
dfx canister --network $NETWORK start $MAINER
# set correct type & register ShareAgent with ShareService
dfx canister call --network $NETWORK $MAINER setMainerCanisterType '(variant {ShareAgent} )'
dfx canister call --network $NETWORK $MAINER setShareServiceCanisterId '("'$SUBNET_0_1_SHARE_SERVICE'")'
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE upgradeMainerControllerAdmin "(record {canisterAddress = \"$MAINER\" })"
# Note: it will fail if maintenance flag is on. Toggle it and retry
dfx canister --network $NETWORK call $MAINER getMaintenanceFlag
dfx canister --network $NETWORK call $MAINER toggleMaintenanceFlagAdmin # it must be off !
# verify
dfx canister call --network $NETWORK $MAINER getMainerCanisterType
dfx canister --network $NETWORK call $MAINER getGameStateCanisterId 
dfx canister --network $NETWORK call $MAINER health
dfx canister --network $NETWORK call $MAINER getMaintenanceFlag
```

# upgrade the Judge

> **Before the upgrade:** [pause the protocol](#which-upgrades-need-a-protocol-pause).

> **After upgrade, re-arm both transient timers** (both are cleared by every
> upgrade): `startTimerExecutionAdmin` (recurring action) and
> `startSendCyclesTimerAdmin` (send-cycles drain). In a full-protocol upgrade
> these are started in the batch sections near the end of this doc — see
> `# start timers of protocol canisters` and
> `# Cycle capping: start the send-cycles drain timers`.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_JUDGE

# from folder: PoAIW/src/Judge
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=judge_ctrlb_canister
CANISTER=$SUBNET_0_1_JUDGE
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_1_JUDGE
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_JUDGE

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/judge_ctrlb_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_JUDGE

# When upgrade fails, do a reinstall
# -> WHEN REINSTALLING, THE LMMs need to be registered again! See step below
# dfx canister install --wasm $RELEASE_DIR/judge_ctrlb_canister.wasm \
#   --network $NETWORK --mode reinstall --wasm-memory-persistence keep \
#    $SUBNET_0_1_JUDGE

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the Judge canister back up
dfx canister --network $NETWORK start  $SUBNET_0_1_JUDGE
dfx canister --network $NETWORK status $SUBNET_0_1_JUDGE     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_JUDGE health

# When reinstalled, issue these commands:
# re-register the LLMs, from PoAIW/src/Judge folder
# scripts/register-llms.sh --network $NETWORK

# set the timer
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE getTimerActionRegularityInSecondsAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE setTimerActionRegularityInSecondsAdmin '(15)'

# reset the isProcessingSubmissions flag
dfx canister --network $NETWORK call   $SUBNET_0_1_JUDGE resetIsProcessingSubmissionsAdmin

# Verify registered LLMs
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE    get_llm_canisters --output json
```

## Update Admin RBAC for Judge

Grant the maintainer principals `#AdminUpdate` so they have admin access without
being a controller. One-time per network — the role assignment persists across upgrades.

```bash
# verify which principals already have admin roles
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE getAdminRoles
# grant #AdminUpdate to the maintainer principals (dev1, dev2)
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'
# verify
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE getAdminRoles
# if needed, revoke
# dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE revokeAdminRole '( "'$DEV1'")'
```

# upgrade the API canister

> **Before the upgrade:** no protocol pause. Avoid 00:00 UTC, when it computes the daily metric.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_2_API

# from folder: PoAIW/src/Api
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=api_canister
CANISTER=$SUBNET_0_2_API
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_2_API
dfx canister --network $NETWORK snapshot create $SUBNET_0_2_API

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/api_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_2_API

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the API canister back up
dfx canister --network $NETWORK start  $SUBNET_0_2_API

# run a few tests to confirm data was preserved
dfx canister --network $NETWORK call $SUBNET_0_2_API getLatestDailyMetric --output json
dfx canister --network $NETWORK call $SUBNET_0_2_API getDailyMetrics '(opt record { start_date = opt "2025-12-21"; end_date = opt "2026-01-21"; limit = null })' --output json

# -------------------------------------------------------------------------
# Start the Activity Feed sync timer (Monitor Api canister logs to follow along)
# -------------------------------------------------------------------------
# The timer syncs winners and challenges from GameState every 300 seconds (default)

# Check current sync interval (should be 300 seconds / 5 minutes)
dfx canister --network $NETWORK call $SUBNET_0_2_API getActivityFeedSyncIntervalAdmin

# Optional: Change the sync interval (in seconds) if needed
# dfx canister --network $NETWORK call $SUBNET_0_2_API setActivityFeedSyncIntervalAdmin '(600)'

# Start the timer (will sync 5 seconds after starting, then every syncInterval seconds)
dfx canister --network $NETWORK call $SUBNET_0_2_API startActivityFeedTimerAdmin

# Wait ~10 seconds for first sync, then verify cache is populated
dfx canister --network $NETWORK call $SUBNET_0_2_API getActivityFeedCacheStatus --output json

# -------------------------------------------------------------------------
# Test the Activity Feed endpoints
# -------------------------------------------------------------------------

# Get activity feed with default pagination (20 winners, 20 challenges)
dfx canister --network $NETWORK call $SUBNET_0_2_API getActivityFeed '(record { winnersLimit = null; winnersOffset = null; challengesLimit = null; challengesOffset = null; sinceTimestamp = null })' --output json

# Get activity feed with custom pagination
dfx canister --network $NETWORK call $SUBNET_0_2_API getActivityFeed '(record { winnersLimit = opt 5; winnersOffset = opt 0; challengesLimit = opt 3; challengesOffset = opt 0; sinceTimestamp = null })' --output json

# Get open challenges from cache
dfx canister --network $NETWORK call $SUBNET_0_2_API getOpenChallengesFromCache --output json
```

## Update Admin RBAC for API canister

```bash
# verify which principals already have admin roles
dfx canister --network $NETWORK call $SUBNET_0_2_API getAdminRoles
# grant #AdminUpdate to the maintainer principals (dev1, dev2)
dfx canister --network $NETWORK call $SUBNET_0_2_API assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call $SUBNET_0_2_API assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'
# if needed, this is how you revoke permissions for a principal
# dfx canister --network $NETWORK call $SUBNET_0_2_API revokeAdminRole '( "'$DEV1'")'
```

## On-chain Daily Metrics setup for the API canister

After every API canister upgrade, point it at this network's ShareService
(`SHARE_SERVICE_CANISTER_ID` defaults to the prd canister id), then start the
pricing timer. Both timers (pricing + daily-metrics) are `transient` — they
do **not** auto-restart on upgrade.

```bash
# Verify the current ShareService canister id on the API canister
dfx canister --network $NETWORK call $SUBNET_0_2_API getShareServiceCanisterIdAdmin

# Set it to this network's ShareService (idempotent — safe to run on prd too)
dfx canister --network $NETWORK call $SUBNET_0_2_API setShareServiceCanisterIdAdmin '("'$SUBNET_0_1_SHARE_SERVICE'")'

# Start the pricing timer (HTTPS outcalls Coinbase + IC API every hour; refreshes immediately on start)
dfx canister --network $NETWORK call $SUBNET_0_2_API startPricingTimerAdmin

# Verify the pricing cache populated with real upstream values
dfx canister --network $NETWORK call $SUBNET_0_2_API getPricingCacheAdmin
```

## Daily Metrics admin smoke tests for the API canister

Verifies the inter-canister read of the ShareService snapshot, the
aggregation path, and the pricing enrichment — **without writing** anything
into the canister's `dailyMetrics` storage. Safe to run any time, including
during the rollout window when Django is still the authoritative writer.

```bash
# Cross-canister read of ShareService (requires the #AdminQuery grant — see ShareService section)
dfx canister --network $NETWORK call $SUBNET_0_2_API pullShareServiceSnapshotAdmin

# Run-status: expect timerActive = false right after upgrade
dfx canister --network $NETWORK call $SUBNET_0_2_API getDailyMetricsRunStatusAdmin

# Compute the metric for yesterday WITHOUT storing it. Inspect the returned
# record to verify the aggregation, pricing, and date look right.
dfx canister --network $NETWORK call $SUBNET_0_2_API previewDailyMetricsAggregationAdmin
```

> When you are ready to start writing the row to canister storage, use
> `triggerDailyMetricsAggregationAdmin` instead — that one writes via
> `storeDailyMetric` (last-writer-wins against any Django write for the same
> date).

## Start the Daily Metrics recurring timer

> ⚠️ Only start AFTER all ShareAgent mAIners have been upgraded AND the
> activity registry has had at least 25 hours to warm up. Before that, the
> recurring timer would write wrong numbers over Django's authoritative row
> every 24 h.

```bash
# Verify the warm-up: activity list should be close to registry size (≥80%)
dfx canister --network $NETWORK call $SUBNET_0_2_API pullShareServiceSnapshotAdmin

# Start the daily-metrics timer (anchored to 00:00 UTC; recurring every 24h)
dfx canister --network $NETWORK call $SUBNET_0_2_API startDailyMetricsTimerAdmin

# Verify
dfx canister --network $NETWORK call $SUBNET_0_2_API getDailyMetricsRunStatusAdmin
```

To stop the daily-metrics timer (e.g. rolling back to the Django writer):

```bash
dfx canister --network $NETWORK call $SUBNET_0_2_API stopDailyMetricsTimerAdmin
```

## Burn-scan setup for the API canister

The burn-scan timer walks the FUNNAI `TokenIndex` canister (ICRC-3 blocks)
and accumulates the running total of burned tokens into `totalBurnedE8s`.
Like every other timer on the Api canister, it does **not** auto-restart
across upgrades and must be started explicitly after every upgrade.

On the first start after upgrading from a build that didn't have this
feature, the scanner starts at block 0 and self-schedules 5-second
follow-ups until it catches up to the head of `TokenIndex`. Expect ~6
hours of catch-up time and non-trivial cycle consumption (each batch
fetches ~250 KB of inter-canister data). After catch-up, the recurring
hourly tick just processes whatever new blocks accumulated in the last
hour.

```bash
# Verify the TokenIndex canister id the Api canister will scan.
# Default points at prd; non-prd networks must override (next command).
dfx canister --network $NETWORK call $SUBNET_0_2_API getTokenIndexCanisterIdAdmin

# Set it for this network (idempotent — safe to run on prd too)
TOKEN_INDEX="<this-network's-token-index-canister-id>"
dfx canister --network $NETWORK call $SUBNET_0_2_API setTokenIndexCanisterIdAdmin "(\"$TOKEN_INDEX\")"

# Start the burn-scan timer (runs one scan immediately, then every hour)
dfx canister --network $NETWORK call $SUBNET_0_2_API startBurnScanTimerAdmin

# Read the current running total + scan cursor
dfx canister --network $NETWORK call --query $SUBNET_0_2_API getTotalBurned
```

To stop the timer (e.g. before a planned upgrade or for ops investigation):

```bash
dfx canister --network $NETWORK call $SUBNET_0_2_API stopBurnScanTimerAdmin
```

To force a one-shot scan without touching the recurring timer:

```bash
dfx canister --network $NETWORK call $SUBNET_0_2_API triggerBurnScanAdmin
```

# upgrade the ArchiveChallenges canister

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_2_ARCHIVE

# from folder: PoAIW/src/ArchiveChallenges
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=archive_challenges_canister
CANISTER=$SUBNET_0_2_ARCHIVE
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_2_ARCHIVE
dfx canister --network $NETWORK snapshot create $SUBNET_0_2_ARCHIVE

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/archive_challenges_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_2_ARCHIVE

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the Archive canister back up
dfx canister --network $NETWORK start  $SUBNET_0_2_ARCHIVE
```

# upgrade the Treasury canister

> **Before the upgrade:** no protocol pause. The conversion of ICP to FUNNAI must be off: a stop halfway
> could swap ICP to FUNNAI without burning the FUNNAI. The upgrade keeps the setting.

```bash
# Expect flag = false. Then there is nothing to do.
dfx canister --network $NETWORK call $SUBNET_0_1_TREASURY getConvertIcpToFunnaiFlag

# ONLY when it is true: turn it off. This is a toggle. When the conversion is off, it turns it ON.
dfx canister --network $NETWORK call $SUBNET_0_1_TREASURY toggleConvertIcpToFunnaiFlagAdmin
# Verify: expect flag = false. Then wait until a conversion that already started is finished.
dfx canister --network $NETWORK call $SUBNET_0_1_TREASURY getConvertIcpToFunnaiFlag
```

If you turned it off, turn it on again after the upgrade only if the conversion should run.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_TREASURY

# from folder: PoAIW/src/Treasury
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=funnai_treasury_canister
CANISTER=$SUBNET_0_1_TREASURY
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
# Save the state before the upgrade: every query method without arguments.
STATE_DIR=/tmp/treasury-upgrade-$NETWORK-$(date +%Y%m%d-%H%M)
mkdir -p $STATE_DIR/before $STATE_DIR/after
perl -0777 -ne 'while(/^\s*(\w+)\s*:\s*\(\s*\)\s*->\s*(\((?:[^()]++|(?2))*\))\s*(?:composite_)?query\s*;/mg){print "$1\n"}' $RELEASE_DIR/deployed-$NETWORK/funnai_treasury_canister.did > $STATE_DIR/methods.txt
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_TREASURY $m '()' > $STATE_DIR/before/$m.txt 2>&1; done
# Expect no output: every query returned Ok
grep -LE "Ok =|principal" $STATE_DIR/before/*.txt

dfx canister --network $NETWORK stop $SUBNET_0_1_TREASURY
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_TREASURY
# -> Note the Snapshot ID, for a roll back. See "Roll back the Treasury".

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/funnai_treasury_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_TREASURY

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the Treasury canister back up
dfx canister --network $NETWORK start  $SUBNET_0_1_TREASURY
dfx canister --network $NETWORK status $SUBNET_0_1_TREASURY     | grep Status
# A query in the first seconds after the start can still fail with IC0508 ("is stopped"): wait 10 seconds and repeat it.
dfx canister --network $NETWORK call --query $SUBNET_0_1_TREASURY health

# Compare the state with before the upgrade. Expect no differences.
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_TREASURY $m '()' > $STATE_DIR/after/$m.txt 2>&1; done
diff -r $STATE_DIR/before $STATE_DIR/after && echo "STATE IDENTICAL"
# -> If anything differs that the release didn't intend: roll back, see "Roll back the Treasury".
```

The Treasury has no timers to start again.

## Roll back the Treasury

Only when the upgrade went wrong, and before you make any other call that changes the Treasury. The snapshot
brings back the old wasm and its state. It does not undo token transfers or changes in the pool, and what the
Treasury recorded after the snapshot is lost.

```bash
dfx canister --network $NETWORK snapshot list $SUBNET_0_1_TREASURY
SNAPSHOT_ID=<the Snapshot ID noted before the install>
dfx canister --network $NETWORK stop $SUBNET_0_1_TREASURY
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_TREASURY $SNAPSHOT_ID
dfx canister --network $NETWORK start $SUBNET_0_1_TREASURY

# Expect the module hash from before the upgrade (see WASM-HASHES.md) and the state from before the upgrade
dfx canister --network $NETWORK status $SUBNET_0_1_TREASURY | grep -E "Status|Module hash"
for m in $(cat $STATE_DIR/methods.txt); do dfx canister --network $NETWORK call --query $SUBNET_0_1_TREASURY $m '()' > $STATE_DIR/after/$m.txt 2>&1; done
diff -r $STATE_DIR/before $STATE_DIR/after && echo "STATE IDENTICAL"
```

# upgrade the ckSigner canister

> On 2026-12-21 the ckSigner has no code on prd and testing: `dfx canister info` shows `Module hash: None`.
> While that is so, the compatibility check and `--mode upgrade` fail.

The ckSigner canister requires a Schnorr key name in addition to the network.

Schnorr Key Names

| Schnorr Key Name | dfx network                 | Signing Cost | Subnet used for signing    |
| ---------------- | --------------------------- | ------------ | -------------------------- |
| `key_1`          | IC mainnet (prd)            | ~26B cycles  | 34-node fiduciary subnet   |
| `test_key_1`     | IC mainnet (testing)        | ~10B cycles  | 13-node application subnet |
| `dfx_test_key`   | Local replica (`dfx start`) | Free         | Local test subnet          |

```bash
# Set SCHNORR_KEY_NAME to match your NETWORK
# NETWORK=prd         -> SCHNORR_KEY_NAME="key_1"
# NETWORK=testing     -> SCHNORR_KEY_NAME="test_key_1"
# NETWORK=local       -> SCHNORR_KEY_NAME="dfx_test_key"
SCHNORR_KEY_NAME="key_1"

# Verify correct network & signing key!
echo "NETWORK=$NETWORK"
echo "SCHNORR_KEY_NAME=$SCHNORR_KEY_NAME"

# from folder: PoAIW/src/ckSigner
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=ck_signer_canister
CANISTER=$(dfx canister --network $NETWORK id ck_signer_canister)
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop ck_signer_canister
dfx canister --network $NETWORK snapshot create ck_signer_canister

# ---------------------------------------------
# To upgrade
dfx canister install ck_signer_canister \
    --mode upgrade \
    --network $NETWORK \
    --wasm $RELEASE_DIR/ck_signer_canister.wasm \
    --argument "(\"$SCHNORR_KEY_NAME\")" \
    --wasm-memory-persistence keep

# To reinstall
# When reinstalling, make sure the redo the steps of the section:
# "Configure fee tokens"
#
dfx canister install ck_signer_canister \
    --mode reinstall \
    --network $NETWORK \
    --wasm $RELEASE_DIR/ck_signer_canister.wasm \
    --argument "(\"$SCHNORR_KEY_NAME\")"

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# Start the canister back up
dfx canister --network $NETWORK start ck_signer_canister
dfx canister --network $NETWORK status ck_signer_canister | grep Status
dfx canister --network $NETWORK call ck_signer_canister health

# Verify Treasury -> go to Configure Treasury section if wrong
dfx canister --network $NETWORK call ck_signer_canister getTreasury

# Verify fee token configuration
dfx canister --network $NETWORK call ck_signer_canister getFeeTokens

# If "Accepted tokens" is empty (e.g. after reinstall), add ckBTC:
#
# | Token | Ledger Canister ID          | Fee        |
# | ----- | --------------------------- | ---------- |
# | ckBTC | mxzaz-hqaaa-aaaar-qaada-cai | 100 (sats) |
#
dfx canister --network $NETWORK call ck_signer_canister addFeeToken \
    '(record { tokenName = "ckBTC"; tokenLedger = principal "mxzaz-hqaaa-aaaar-qaada-cai"; fee = 100 : nat })'
dfx canister --network $NETWORK call ck_signer_canister getFeeTokens
```

## Configure ckSigner treasury

The treasury is where all signing fees are sent. Default: funnAI Treasury Canister (prd).
After a reinstall, verify the treasury is correct. For testing, set it to the testing treasury.

```bash
echo "Using network: $NETWORK"

# Check current treasury
dfx canister --network $NETWORK call ck_signer_canister getTreasury

# Set treasury (only needed if default is wrong, e.g. for testing network)
# dfx canister --network $NETWORK call ck_signer_canister setTreasury  '(record { treasuryName = "<description>"; treasuryPrincipal = principal "<principal>" })'
```

## Configure ckSigner fee tokens

After upgrade, configure the accepted ICRC-2 fee tokens.

```bash
echo "Using network: $NETWORK"

# Check current fee token configuration
dfx canister --network $NETWORK call ck_signer_canister getFeeTokens

## Fee Token Configuration
#
# | Token | Ledger Canister ID          | Fee        |
# | ----- | --------------------------- | ---------- |
# | ckBTC | mxzaz-hqaaa-aaaar-qaada-cai | 100 (sats) |

dfx canister --network $NETWORK call ck_signer_canister addFeeToken \
    '(record { tokenName = "ckBTC"; tokenLedger = principal "mxzaz-hqaaa-aaaar-qaada-cai"; fee = 100 : nat })'

# Verify fee tokens are configured
dfx canister --network $NETWORK call ck_signer_canister getFeeTokens

# Verify sign rejects without payment (should return "Fee payment required" error)
dfx canister --network $NETWORK call ck_signer_canister sign \
    '(record { botName = "testbot"; message = blob "\00\01\02\03\04\05\06\07\08\09\0a\0b\0c\0d\0e\0f\10\11\12\13\14\15\16\17\18\19\1a\1b\1c\1d\1e\1f"; payment = null })'

# To remove a fee token (if needed):
# dfx canister --network $NETWORK call ck_signer_canister removeFeeToken \
#     '(record { tokenLedger = principal "mxzaz-hqaaa-aaaar-qaada-cai" })'
```

# upgrade the mAInerCreator

## Close the sale of new mAIners and the marketplace

No protocol pause. The GameState calls the mAInerCreator when a new mAIner is created and when a player
buys another player's mAIner on the marketplace. If the mAInerCreator is stopped during a marketplace
purchase, the purchase fails and the buyer is refunded, minus two ledger fees (a GameState of release-24 or
older keeps the ICP). So close both first, and check that no mAIner upgrade is running.

```bash
# 1. Sale of new mAIners. Expect 0: it is closed, and there is nothing to do.
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getAvailableMainers

# ONLY when it is not 0: note the limit, lower it until getAvailableMainers returns 0,
# and wait until creations that already started are finished.
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getLimitForCreatingMainerAdmin '(record { mainerType = variant { ShareAgent } })'
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setLimitForCreatingMainerAdmin '(record { mainerType = variant { ShareAgent }; newLimit = <new limit> : nat })'

# 2. Marketplace. Note whether it was open, then close it, and check that it returns false.
# If the GameState does not know these methods, upgrade the GameState first.
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getMarketplaceOpenFlag
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setMarketplaceOpenAdmin '(false)'
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getMarketplaceOpenFlag
# Purchases that already started must finish first: wait 5 minutes.
```

After the upgrade, open the marketplace again if it was open: `setMarketplaceOpenAdmin '(true)'`.
Raise the limit again only if new mAIners should be sold.

## Upgrade

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $SUBNET_0_1_MAINER_CREATOR

# from folder: PoAIW/src/mAInerCreator
RELEASE_REPO=onicai/PoAIW
RELEASE=release-22       # change to the release that you deploy
RELEASE_DIR=/tmp/PoAIW-$RELEASE
NAME=mainer_creator_canister
CANISTER=$SUBNET_0_1_MAINER_CREATOR
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop $SUBNET_0_1_MAINER_CREATOR
dfx canister --network $NETWORK snapshot create $SUBNET_0_1_MAINER_CREATOR

# Install the wasm of the release
dfx canister install --wasm $RELEASE_DIR/mainer_creator_canister.wasm \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    $SUBNET_0_1_MAINER_CREATOR

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

# start the mAInerCreator canister back up
dfx canister --network $NETWORK start  $SUBNET_0_1_MAINER_CREATOR
dfx canister --network $NETWORK status $SUBNET_0_1_MAINER_CREATOR     | grep Status
dfx canister --network $NETWORK call   $SUBNET_0_1_MAINER_CREATOR health

# ensure the correct wasm & did files are in this folder
# -> PoAIW/src/mAInerCreator/files
#
# PROMOTE a release to be the ShareAgent wasm.
# From folder: PoAIW/src/mAInerCreator
#
# A release holds ONE role-neutral wasm, mainer_canister.wasm, used for both the
# ShareService and the ShareAgents. Copying it into files/ is the promotion gate: the
# moment this build becomes what ShareAgents run. It keeps the role-specific name there
# because mAInerCreator deliberately holds a pinned, older build than the ShareService.
gh release download $RELEASE --repo $RELEASE_REPO --dir $RELEASE_DIR --clobber --pattern "mainer_canister.*" --pattern SHA256SUMS
(cd $RELEASE_DIR && shasum -a 256 --ignore-missing -c SHA256SUMS) # expect OK for each file
shasum -a 256 $RELEASE_DIR/mainer_canister.wasm # confirm it is the TARGET_HASH
cp $RELEASE_DIR/mainer_canister.did  files/mainer_ctrlb_canister.did
cp $RELEASE_DIR/mainer_canister.wasm files/mainer_ctrlb_canister.wasm
#
# 🚫 OBSOLETE — funnAI will NEVER deploy new LLM canisters via mAInerCreator.
# LLM canisters (Challenger / Judge / ShareService) are deployed and upgraded
# DIRECTLY with funnAI/scripts/upgrade_llms.sh and funnAI/scripts/deploy_llm.sh.
# The llama_cpp wasm/model therefore no longer needs to be copied into, or
# uploaded to, mAInerCreator. The llama_cpp steps below are kept for historical
# reference only — do NOT run them.
# (The mAIner CONTROLLER wasm steps remain valid: mAInerCreator still creates the
#  ShareAgent mAIner controllers. This obsoletion applies ONLY to the LLM wasm/model.)
#
# From folder: PoAIW/llms/llama_cpp_canister/build
# shasum -a 256 llama_cpp.wasm # confirm it is the deployed llm wasm
# cp llama_cpp.did ../../../src/mAInerCreator/files/llama_cpp.did
# cp llama_cpp.wasm ../../../src/mAInerCreator/files/llama_cpp.wasm
#
# -> More details in PoAIW/src/mAInerCreator/README.md
#
# from folder: PoAIW/src/mAInerCreator
#
# (if changed) Upload the mainer controller canister wasm
shasum -a 256 files/mainer_ctrlb_canister.wasm # verify
python -m scripts.upload_mainer_controller_canister --network $NETWORK --canister mainer_creator_canister --wasm files/mainer_ctrlb_canister.wasm --candid $RELEASE_DIR/mainer_creator_canister.did
# -> Repeat for all networks, used to test mAInerCreator
#
# 🚫 OBSOLETE — do NOT upload an LLM wasm/model to mAInerCreator (see the note
# above: funnAI never deploys LLMs via mAInerCreator). Kept for reference only.
# # (if changed) Upload the mainer LLM canister wasm
# shasum -a 256 files/llama_cpp.wasm # verify
# python -m scripts.upload_mainer_llm_canister_wasm --network $NETWORK --canister mainer_creator_canister --wasm files/llama_cpp.wasm --candid src/declarations/mainer_creator_canister/mainer_creator_canister.did
#
# # (if changed) Upload the mainer LLM model file (gguf)
# shasum -a 256 files/qwen2.5-0.5b-instruct-q8_0.gguf # verify
# python -m scripts.upload_mainer_llm_canister_modelfile --network $NETWORK --canister mainer_creator_canister --chunksize 2000000 --wasm files/qwen2.5-0.5b-instruct-q8_0.gguf --hf-sha256 "ca59ca7f13d0e15a8cfa77bd17e65d24f6844b554a7b6c12e07a5f89ff76844e" --candid src/declarations/mainer_creator_canister/mainer_creator_canister.did

# Verify the sha256 hashes of all uploaded files
# Warning: do not run this while upload is in process. Wait till it is fully completed.
#          It uses a lazy evaluation logic.
dfx canister --network $NETWORK call mainer_creator_canister getSha256HashesAdmin
```

## No admin roles

The mAInerCreator has no admin roles: only its controllers can call its admin methods.
https://github.com/onicai/PoAIW/pull/170, which would have added roles, was closed without merging.

## Controllers of the ShareAgents

The 754 ShareAgents on prd have the mAInerCreator as their **sole** controller. The maintainers cannot stop,
start, snapshot or status one, and `upgrade_mainers.sh` cannot run.

> 🚨 **The mAInerCreator has no method to make the maintainers controllers of these ShareAgents again.**
> https://github.com/onicai/PoAIW/pull/170, which would have added one, was closed without merging, and nothing
> has replaced it. `scripts/add_maintainer_controllers.sh` needs that method, so it does not work.

A newly created mAIner still starts with the mAInerCreator and both maintainers as controllers. This brings it in
line with the others:

```bash
# from folder: funnAI
scripts/remove_maintainer_controllers.sh --network $NETWORK --mainer <canister-id> --target-hash 0x<mAIner wasm hash> --creator-hash 0x<mAInerCreator wasm hash>
scripts/audit_mainer_controllers.sh --network $NETWORK --all --check-log-viewers
```

## Post-reinstall configuration (mAInerCreator)

`--mode reinstall` wipes the mAInerCreator's stable state. The wasm/model
uploads above re-populate the canister files, but `MASTER_CANISTER_ID`
resets to its hard-coded **prd** default (`r5m5y-diaaa-aaaaa-qanaa-cai`).
That default is wrong on every other network and **will silently break
mAIner marketplace purchases** — `addControllerToMainerCanister` checks
that the caller equals `MASTER_CANISTER_ID`, so calls from a non-prd
GameState are rejected as `#Unauthorized`. The buyer's ICP is refunded
and the user sees:

```
Purchase completion failed: {"GenericError":{"message":"Controller update failed, ICP refunded","error_code":2}}
```

Set the master canister id to the current network's GameState after every
reinstall (no-op on prd, since the default already matches):

```bash
# verify current value
dfx canister --network $NETWORK call $SUBNET_0_1_MAINER_CREATOR getMasterCanisterIdAdmin

# set it to this network's GameState
dfx canister --network $NETWORK call $SUBNET_0_1_MAINER_CREATOR setMasterCanisterId '("'$SUBNET_0_1_GAMESTATE'")'

# verify
dfx canister --network $NETWORK call $SUBNET_0_1_MAINER_CREATOR getMasterCanisterIdAdmin
```

Regular `--mode upgrade` preserves stable state and does not need this step.

## Testing the mAInerCreator

Final test must be done by creating a mAIner via the UI, but initial test you can do with dfx.

Call the `spinUpMainerControllerCanisterForUserAdmin` endpoint as described in PoAIW/src/GameState/README.md 

# upgrade the funnai_backend

```bash
# Verify correct network & canister settings !
echo $NETWORK

# from folder: funnAI/src/funnai_backend
RELEASE_REPO=onicai/funnAI
RELEASE=release-1       # change to the release that you deploy
RELEASE_DIR=/tmp/funnAI-$RELEASE
NAME=funnai_backend
CANISTER=funnai_backend
```

Then [download and check the files](#download-and-check-the-files) and
[check the compatibility](#check-the-compatibility).

```bash
dfx canister --network $NETWORK stop funnai_backend
dfx canister --network $NETWORK snapshot create funnai_backend

# Install the wasm of the release
# The argument is required, but an upgrade keeps the custodians that the backend already has
dfx canister install --wasm $RELEASE_DIR/funnai_backend.wasm \
    --argument "( principal \"$(dfx identity get-principal)\" )" \
    --network $NETWORK --mode upgrade --wasm-memory-persistence keep \
    funnai_backend

# Compare the module hash: expect the same hash twice
dfx canister --network $NETWORK info $CANISTER | grep "Module hash"
shasum -a 256 $RELEASE_DIR/$NAME.wasm

dfx canister --network $NETWORK start funnai_backend
```

# upgrade the funnai_frontend

The frontend is a dfx **assets** canister. `dfx canister info` prints the stock
certified-assets wasm, which does **not** include the UI. Deploy the `dist/` of the
release, and verify by hashing live HTTPS bodies.

> Use dfx 0.29.2, the version that CI pins. `dfx deploy` installs the asset canister wasm that comes with the
> dfx version, so an older dfx puts an older one on the canister. The wasm of 0.29.2 has module hash `423f20ee…`.

```bash
# Expect prd. The dist/ of a release is built for prd only: its files hold the prd canister ids.
echo $NETWORK

# from folder: funnAI
RELEASE=release-1       # change to the release that you deploy
RELEASE_DIR=/tmp/funnAI-$RELEASE

# Check out the commit of the release: `dfx deploy` uses the dist/ only when it was built from the checked-out commit
git fetch --tags origin
git checkout $RELEASE

gh release download $RELEASE --repo onicai/funnAI --dir $RELEASE_DIR --clobber --pattern '*dist*' --pattern SHA256SUMS
# Expect OK for dist.sha256 and funnai_frontend_dist.tar.xz. Otherwise STOP.
(cd $RELEASE_DIR && shasum -a 256 --ignore-missing -c SHA256SUMS)

# Put the dist/ of the release in place of the old one
rm -rf dist
tar -xJf $RELEASE_DIR/funnai_frontend_dist.tar.xz
# On some drives macOS adds ._ files, and the deploy would upload them
find dist -name '._*' -delete
# Expect OK for every file
(cd dist && shasum -a 256 -c $RELEASE_DIR/dist.sha256)
# Expect 2 more files than hashes: dist.sha256 leaves out .ic-assets.json and .reproducible-build
find dist -type f | wc -l; wc -l < $RELEASE_DIR/dist.sha256

# Expect COMMIT to be the checked-out commit, and NETWORK=prd.
# Otherwise STOP: `dfx deploy` would build the website on your machine.
cat dist/.reproducible-build; git rev-parse HEAD

# Do not run `dfx generate` as part of this deploy: newer dfx emits different JS bindings.
dfxvm install 0.29.2    # once per machine; it leaves your default version as it is
dfx +0.29.2 deploy funnai_frontend --network $NETWORK

# Expect the module hash 0x423f20ee...
dfx canister --network $NETWORK info funnai_frontend

# Verify: compare the live website with the release. Expect MATCH
mkdir -p src/funnai_frontend/out
cp $RELEASE_DIR/dist.sha256 src/funnai_frontend/out/
VERIFY_NETWORK=$NETWORK bash src/funnai_frontend/scripts/verify-assets.sh

# The fingerprint, for WASM-HASHES.md (group E)
shasum -a 256 $RELEASE_DIR/dist.sha256

# Go back to the branch you were on
git checkout -
```

For another network than prd, build the website yourself with the network's canister ids: see
[src/funnai_frontend/README.md](src/funnai_frontend/README.md).

# un-pause protocol
```bash
# From folder: funnAI

# Toggle it
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE togglePauseProtocolFlagAdmin

# verify
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getPauseProtocolFlag
```

# start timers of protocol canisters

In this order:

```bash
# From folder: funnAI
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         startTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE startTimerExecutionAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    startTimerExecutionAdmin
# -> The timers of the Judge and the Challenger start 5 seconds after this call. Wait for that before you
#    stop one again: stopTimerExecutionAdmin has no effect within those 5 seconds.

# The GameState's auto top-up timer, after a GameState upgrade. Expect timerActive = true.
# Only once it is set up: see "Automatic top-ups from the GameState".
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE     startAutoTopupTimerAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE     getAutoTopupAdmin

# If you changed the Challenger timer interval, note it is a stble var.
# You will need to call setTimerActionRegularityInSecondsAdmin, as in:
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER setTimerActionRegularityInSecondsAdmin '(420)'
```

# Cycle capping: start the send-cycles drain timers

Each controller (Challenger, ShareService, Judge) has a recurring **send-cycles
timer** that drains excess cycles down to GameState via the existing fixed-chunk
`sendCyclesToGameStateCanister` logic. The timer is **transient (in-memory) and
does NOT survive an upgrade** — re-arm it after every controller upgrade.

```bash
# From folder: funnAI  (run after upgrading each controller)
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    startSendCyclesTimerAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE startSendCyclesTimerAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         startSendCyclesTimerAdmin

# Period defaults to 3600s (1 hour). To change (per controller):
# dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER setSendCyclesPeriodInSecondsAdmin '(3600)'
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    getSendCyclesPeriodInSecondsAdmin

# To stop a drain timer:
# dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER stopSendCyclesTimerAdmin
```

The drain keeps `MIN_CYCLES_BALANCE` (30T default) and sends the fixed
`CYCLES_AMOUNT_TO_GAME_STATE_CANISTER` (10T default) per tick when the balance
allows. Both are admin-tunable via the existing
`setMinCyclesBalanceAdmin` / `setCyclesToSendToGameStateAdmin` (now also on the
ShareService/mAIner canister).

## Cycle capping: verify the drain thresholds

The drain only fires when `balance >= CYCLES_AMOUNT_TO_GAME_STATE_CANISTER +
MIN_CYCLES_BALANCE` (send chunk + keep floor). The intended prd values are the
code defaults: **30T floor / 10T chunk** (drains when balance >= 40T). If they
are set higher than the controller's steady-state balance, the drain will never
fire and the log shows `#Ok({added = false; amount = 0})` on every tick.

Verify (all three controllers):

```bash
# From folder: funnAI  (prd)
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    getMinCyclesBalanceAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    getCyclesToSendToGameStateAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getMinCyclesBalanceAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE getCyclesToSendToGameStateAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         getMinCyclesBalanceAdmin
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         getCyclesToSendToGameStateAdmin
```

Each `getMinCyclesBalanceAdmin` should return `30_000_000_000_000` and each
`getCyclesToSendToGameStateAdmin` should return `10_000_000_000_000`. Fix any
that differ:

```bash
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    setMinCyclesBalanceAdmin        '(30_000_000_000_000)'
dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    setCyclesToSendToGameStateAdmin '(10_000_000_000_000)'
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE setMinCyclesBalanceAdmin        '(30_000_000_000_000)'
dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE setCyclesToSendToGameStateAdmin '(10_000_000_000_000)'
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         setMinCyclesBalanceAdmin        '(30_000_000_000_000)'
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         setCyclesToSendToGameStateAdmin '(10_000_000_000_000)'
```

Note: `MIN_CYCLES_BALANCE` also sets the LLM funding cap (LLMs are topped up only
when below this threshold), so keep it at 30T for both purposes. These are stable
vars and survive upgrades — only re-check them if you suspect they were changed.

## LLM cycles cap

Each controller also skips funding its LLM when the LLM's cached cycle balance
(read via the v0.11.0 `get_cycle_balance` query) is above the **same
`MIN_CYCLES_BALANCE`** threshold — there is no separate LLM-cap endpoint.
Fail-open: if the balance can't be read, it funds anyway. Tune via
`setMinCyclesBalanceAdmin` (≥20T guard).

> **mAIner / ShareService note:** the LLM cap and the send-cycles drain are
> active **only on the `#ShareService` role**; `#Own`/`#ShareAgent` mAIners are
> unaffected. The ShareService admin endpoints are role-gated (`#AdminUpdate`),
> not controller-gated.

# Cleanup the snapshots

After a couple of hours, if everything looks good, remove the snapshots to save memory

```bash
# list & delete the snapshots
dfx canister --network $NETWORK snapshot list   $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK snapshot delete $SUBNET_0_1_GAMESTATE     <snapshot-id>

dfx canister --network $NETWORK snapshot list   $SUBNET_0_1_CHALLENGER    
dfx canister --network $NETWORK snapshot delete $SUBNET_0_1_CHALLENGER    <snapshot-id>

dfx canister --network $NETWORK snapshot list   $SUBNET_0_1_SHARE_SERVICE 
dfx canister --network $NETWORK snapshot delete $SUBNET_0_1_SHARE_SERVICE <snapshot-id>

dfx canister --network $NETWORK snapshot list   $SUBNET_0_1_JUDGE
dfx canister --network $NETWORK snapshot delete $SUBNET_0_1_JUDGE         <snapshot-id>

dfx canister --network $NETWORK snapshot list   ck_signer_canister
dfx canister --network $NETWORK snapshot delete  ck_signer_canister <snapshot-id>
```

# Load a snapshot to ROLL BACK

Use the snapshots to roll back everything

```bash
# stop timers > pause > stop canisters , as described above

# list & load the snapshots
dfx canister --network $NETWORK snapshot list $SUBNET_0_1_GAMESTATE
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_GAMESTATE     <snapshot-id>

dfx canister --network $NETWORK snapshot list $SUBNET_0_1_CHALLENGER    
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_CHALLENGER    <snapshot-id>

dfx canister --network $NETWORK snapshot list $SUBNET_0_1_SHARE_SERVICE 
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_SHARE_SERVICE <snapshot-id>

dfx canister --network $NETWORK snapshot list $SUBNET_0_1_JUDGE
dfx canister --network $NETWORK snapshot load $SUBNET_0_1_JUDGE         <snapshot-id>

dfx canister --network $NETWORK stop ck_signer_canister
dfx canister --network $NETWORK snapshot list ck_signer_canister
dfx canister --network $NETWORK snapshot load ck_signer_canister <snapshot-id>
dfx canister --network $NETWORK start ck_signer_canister
dfx canister --network $NETWORK call ck_signer_canister health

# start canisters > unpause > start timers, as described above
```

--------------------------------------------------------

# Deploy or Upgrade LLMs

## IMPORTANT: Also upload wasm to mAInerCreator

Even though we are not using the mAInerCreator to upgrade mAIners, it
is important to keep the wasm file up to date.

## Get latest llama_cpp_canister release

Store latest release in the folder PoAIW/llms/llama_cpp_canister
Follow instructions of PoAIW/llms/llama_cpp_canister/README-instructions.md

## Description

Deploying or upgrading LLMs is normally a **live rolling upgrade**: no protocol
pause, no challenge drain. `scripts/upgrade_llms.sh` takes ONE LLM offline at a
time (removes it from its controller, snapshots, installs, reloads the model,
re-registers) while the protocol keeps running on the other LLMs.

When the version you install is llama_cpp_canister v0.23.0 or later, this also holds when the
prompt-cache format changed: the LLM discards a prompt cache that it cannot trust, and reads
the prompt again. That only takes longer.

🚨 **Going back to a version older than v0.23.0** is different: it does not check the caches.
Unless the `llama_cpp_onicai_fork` commit is the same in both releases, the caches of all open
challenges must be gone first: stop the Challenger timer, wait until `getNumCurrentChallengesAdmin`
and `getNumOpenSubmissionsForOpenChallengesAdmin` on the GameState both return 0, and then
[pause the protocol](#which-upgrades-need-a-protocol-pause). Move all LLMs in that one pause, the
Challenger's included: otherwise it makes new caches that the older LLMs cannot check.

We create, update & manage the LLMs from these folders:
- `PoAIW/llms/Challenger`
- `PoAIW/llms/Judge`
- `PoAIW/llms/mAIner` 

In these folders, the following files are used by dfx:
- dfx.json : `llm_#`    -> used by `dfx deploy`
- canister_ids.json     -> used & updated by `dfx deploy`


## Deploy a new LLM

### Using script (recommended)

The `deploy_llm.sh` script automates the full deployment of a new LLM canister:
creates it on a subnet, uploads the model, configures controllers, admin roles,
log viewers, and tests the LLM.

```bash
# from folder: funnAI
# Activate the conda environment
conda activate funnAI

# Dry run first to see what will happen
scripts/deploy_llm.sh --network $NETWORK --llm-type <challenger|judge|share_service> [--subnet <subnet-id>] --dry-run

# Deploy for real
scripts/deploy_llm.sh --network $NETWORK --llm-type <challenger|judge|share_service> [--subnet <subnet-id>]
```

The script will:
1. Find the next available `llm_N` index in `canister_ids.json`
2. Ensure the entry exists in `dfx.json`
3. Auto-select a subnet with < 3 LLMs (or use `--subnet` to override)
4. Deploy, health-check, verify subnet, configure controllers & admin roles
5. Upload and load the model, set max_tokens, pause logs/chats
6. Add log viewers, test the LLM
7. Update `canister_ids.json` and `canister_ids-{network}.env`

If deployment fails partway through, the script prints the canister ID and
a `delete_llm.sh` command to clean up.

**Next step: add the LLM to the protocol**
- See section below: "Add new LLM to the protocol"

### Manually using dfx commands

- Select a new subnet, if needed, and record it in our tracking spreadsheet:
    https://docs.google.com/spreadsheets/d/1KeyylEYVs3cQvYXOc9RS0q5eWd_vWIW1UVycfDEIkBk/edit?gid=0#gid=0

- Add the subnet to `funnAI/scripts/canister_ids-prd.env`

- Add the llm_# entries to `PoAIW/llms/xxx/dfx.json`

- Create the canister

    ```bash
        NETWORK=prd

        # Deploy it
        # from folder: PoAIW/llms/xxx
        dfx deploy --network $NETWORK llm_<#> --subnet <subnet-id> --mode install

        # -> Update the file: `funnAI/scripts/canister_ids-prd.env`

        # Verify that the LLM ended up on the correct subnet
        # (Need to call it twice if it returns 'null' the first time)
        LLM="<canister-id>"
        curl -s "https://ic-api.internetcomputer.org/api/v3/canisters/$LLM" | jq -r '.subnet_id'
    ```

- Add ctrlb_canister as a controller

    ```bash
        NETWORK=prd

        # from folder: funnAI
        source scripts/canister_ids-$NETWORK.env

        # verify
        echo "Using network type: $NETWORK"
        echo "SUBNET_0_1_CHALLENGER   : $SUBNET_0_1_CHALLENGER"
        echo "SUBNET_0_1_SHARE_SERVICE: $SUBNET_0_1_SHARE_SERVICE"
        echo "SUBNET_0_1_JUDGE        : $SUBNET_0_1_JUDGE"

        # from folder: PoAIW/llms/xxx

        # For Challenger LLM
        dfx canister --network $NETWORK update-settings llm_<#> --add-controller $SUBNET_0_1_CHALLENGER

        # For ShareService LLM
        dfx canister --network $NETWORK update-settings llm_<#> --add-controller $SUBNET_0_1_SHARE_SERVICE

        # For Judge LLM
        dfx canister --network $NETWORK update-settings llm_<#> --add-controller $SUBNET_0_1_JUDGE

    ```

- Add Admin as controllers

    ```bash
        NETWORK=prd
        DEV2="cda4n-7jjpo-s4eus-yjvy7-o6qjc-vrueo-xd2hh-lh5v2-k7fpf-hwu5o-yqe"
        DEV1="chfec-vmrjj-vsmhw-uiolc-dpldl-ujifg-k6aph-pwccq-jfwii-nezv4-2ae"
        dfx canister --network $NETWORK update-settings $llm --add-controller $DEV2
        dfx canister --network $NETWORK update-settings $llm --add-controller $DEV1
    ```

- Register the canister with CycleOps

    This adds controller: 2daxo-giaaa-aaaap-anvca-cai

- Upload the model

    ```bash
        # from folder: PoAIW/llms/xxx
        NETWORK=prd
        LLAMA_CPP_CANISTER_PATH="../../../../llama_cpp_canister"
        export PYTHONPATH="${PYTHONPATH}:$(realpath $LLAMA_CPP_CANISTER_PATH)"
        MODEL="models/Qwen/Qwen2.5-0.5B-Instruct-GGUF/qwen2.5-0.5b-instruct-q8_0.gguf"
        LLM="<canister-id>"
        python -m scripts.upload --network $NETWORK --canister $LLM --canister-filename models/model.gguf $MODEL
    ```

- Update the scripts that automate deployment:

    Note: We do not use these scripts for prd right now.
          We do maintain them, in case we need to do a wholesale upgrade later on.
          For example when we are upgrading to a new LLM model.

    - Update script `PoAIW/llms/xxx/2-deploy.sh` to reflect the changed LLM configuration

        ```bash
        # eg. for Challenger: `PoAIW/llms/Challenger/scripts/2-deploy.sh`
        elif [ "$NETWORK_TYPE" = "prd" ]; then
            NUM_LLMS_DEPLOYED=2
            # Deploy 2 LLMs across two subnets, for failover and redundancy
            # https://docs.google.com/spreadsheets/d/1KeyylEYVs3cQvYXOc9RS0q5eWd_vWIW1UVycfDEIkBk/edit?gid=0#gid=0
            # SUBNET_1_1
            SUBNET_LLM_0="w4asl-4nmyj-qnr7c-6cqq4-tkwmt-o26di-iupkq-vx4kt-asbrx-jzuxh-4ae"
            ...etc...
        ```

    - Update the other scripts for the LLMs:

        - `PoAIW/llms/xxx/scripts/3-upload-model.sh`
        - `PoAIW/llms/xxx/scripts/4-load-model.sh`
        - `PoAIW/llms/xxx/scripts/5-set-max-tokens.sh`
        - `PoAIW/llms/xxx/scripts/6-register-ctrlb-canister.sh`
        - `PoAIW/llms/xxx/scripts/7-log-pause.sh`
        - `PoAIW/llms/xxx/scripts/7-log-resume.sh`
        - `PoAIW/llms/xxx/scripts/balance.sh`
        - `PoAIW/llms/xxx/scripts/memory.sh`
        - `PoAIW/llms/xxx/scripts/ready-check.sh`
        - `PoAIW/llms/xxx/scripts/status.sh`
        - `PoAIW/llms/xxx/scripts/top-off.sh`

        ```bash
        if [ "$NETWORK_TYPE" = "prd" ]; then
            NUM_LLMS_DEPLOYED=...
        fi
        ```

    - Update `PoAIW/src/xxx/scripts/register-llms.sh` for the Controller:

        ```bash
        if [ "$NETWORK_TYPE" = "prd" ]; then
            NUM_LLMS_DEPLOYED=...
            NUM_LLMS_ROUND_ROBIN=...
        fi
        ```

## Add new LLM to the protocol

### Using script (recommended)

The `add_llm.sh` script adds a deployed LLM to the protocol by registering it
with the controller canister and updating the GameState LLM count.

```bash
# from folder: funnAI

# Dry run first
scripts/add_llm.sh --network $NETWORK --canister-id <canister-id> --dry-run

# Add for real
scripts/add_llm.sh --network $NETWORK --canister-id <canister-id>
```

The script will:
1. Show current LLMs registered in the controller
2. Call `add_llm_canister` on the controller
3. Verify the LLM count increased
4. Update GameState via `setCyclesFlowAdmin` (`numChallengerLlms` / `numJudgeLlms` / `numShareServiceLlms`)

**Manual step after add_llm.sh:**
- Register the canister with CycleOps (adds controller `2daxo-giaaa-aaaap-anvca-cai`)
- Record the new subnet (if new) in the tracking spreadsheet:
  https://docs.google.com/spreadsheets/d/1KeyylEYVs3cQvYXOc9RS0q5eWd_vWIW1UVycfDEIkBk/edit?gid=0#gid=0



### Manually using dfx commands

#### For Challenger
```bash
    LLM="<canister-id>"
    # Add it to the Challenger ctrlb canister
    dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    get_llm_canisters --output json
    dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    add_llm_canister "(record {canister_id = \"$LLM\"})"
    dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    get_llm_canisters --output json

    # update GameState cycle cost calculations
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesFlowAdmin | grep numChallengerLlms
    NUM_LLMS_DEPLOYED=....
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setCyclesFlowAdmin "(record {numChallengerLlms = opt ($NUM_LLMS_DEPLOYED : nat);})"
```

#### For ShareService
```bash
    LLM="<canister-id>"
    # Add it to the ShareService ctrlb canister
    dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE    get_llm_canisters --output json
    dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE    add_llm_canister "(record {canister_id = \"$LLM\"})"
    dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE    get_llm_canisters --output json

    # update GameState cycle cost calculations
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesFlowAdmin | grep numShareServiceLlms
    NUM_LLMS_DEPLOYED=....
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setCyclesFlowAdmin "(record {numShareServiceLlms = opt ($NUM_LLMS_DEPLOYED : nat);})"
```

#### For Judge
```bash
    LLM="<canister-id>"
    # Add it to the Judge ctrlb canister
    dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE    add_llm_canister "(record {canister_id = \"$LLM\"})"
    dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE    get_llm_canisters --output json

    # update GameState cycle cost calculations
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE getCyclesFlowAdmin | grep numJudgeLlms
    NUM_LLMS_DEPLOYED=...
    dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE setCyclesFlowAdmin "(record {numJudgeLlms = opt ($NUM_LLMS_DEPLOYED : nat);})"
```

## Delete an LLM

### Using script (recommended)

The `delete_llm.sh` script removes an LLM from the protocol, deletes the canister
(returning cycles to the wallet), and cleans up `canister_ids.json` and the env file.

```bash
# from folder: funnAI

# Dry run first
scripts/delete_llm.sh --network $NETWORK --canister-id <canister-id> --dry-run

# Delete for real
scripts/delete_llm.sh --network $NETWORK --canister-id <canister-id>
```

The script will:
1. Check cycles balance
2. Remove the LLM from the controller canister
3. Wait 180 seconds for in-flight requests to complete
4. Delete the canister (cycles returned to wallet)
5. Remove entry from `canister_ids.json`
6. Remove entry from `canister_ids-{network}.env`

### Manually using dfx commands

```bash
    NETWORK=prd
    source scripts/canister_ids-$NETWORK.env
    LLM="<canister-id>"

    # Remove from controller (pick the right one for your LLM type)
    # For Challenger
    dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    remove_llm_canister "(record {canister_id = \"$LLM\"})"
    # For ShareService
    dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE remove_llm_canister "(record {canister_id = \"$LLM\"})"
    # For Judge
    dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         remove_llm_canister "(record {canister_id = \"$LLM\"})"

    # Wait for in-flight requests (180 seconds recommended)
    sleep 180

    # Delete the canister (cycles returned to wallet)
    dfx canister --network $NETWORK delete $LLM

    # Manually clean up:
    # - Remove entry from canister_ids.json in the LLM directory
    # - Remove entry from funnAI/scripts/canister_ids-{network}.env
```


## Replace an LLM (delete + deploy + add)

To replace an existing LLM (e.g. moving it to a different subnet):

```bash
# 1. Delete the old LLM
scripts/delete_llm.sh --network $NETWORK --canister-id <old-canister-id>

# 2. Deploy a new LLM
scripts/deploy_llm.sh --network $NETWORK --llm-type <challenger|judge|share_service> [--subnet <subnet-id>]

# 3. Add the new LLM to the protocol
scripts/add_llm.sh --network $NETWORK --canister-id <new-canister-id>

# 4. Manual steps:
#    - Register new canister with CycleOps
```


## Upgrade an existing LLM

No protocol pause and no drain: the script takes the LLM away from its controller first. The
Challenger has only one LLM, so no new challenges are made while that one is upgraded. The exception is
going back to a version older than v0.23.0: see the [Description](#description).

- A job that still runs on the LLM is lost when the LLM stops, and a Judge job can take longer than the
  script's 180-second wait. So when the script asks `Skip the delay?`, first look at the controller's log
  (commands below) until the last job of this LLM has ended. Then answer `n`: do not skip the wait.
- **Judge and ShareService: replace only one LLM first**, with `--canister-id`. Do the others only after
  that LLM has correctly taken part in the protocol: it generated (ShareService) or scored (Judge) a real
  answer. The script's own test generates only one token. When there is no work, wait for it.
- Monitor the logs of the LLM and of its controller, during and after each upgrade. The LLM's log shows
  traps and errors, but the script turns most of its other logging off (`log_pause`). The controller's
  log shows which LLM got a job, and whether the job finished.

```bash
    # Takes the LLM offline, upgrades it, tests it, and puts it back online
    # Script will pause to ask for confirmation a couple of times
    scripts/upgrade_llms.sh --network $NETWORK [--canister-id <canister-id>]

    # Monitor the LLM
    LLM=<canister-id>
    dfx canister --network $NETWORK logs $LLM --follow

    # ShareService: expect "llmCanister = <the LLM>", then "returned from addChallengeResponseToShareAgent"
    dfx canister --network $NETWORK logs $SUBNET_0_1_SHARE_SERVICE | grep -E "llmCanister = |returned from addChallengeResponseToShareAgent|threw|processRespondingToChallenge error" | cut -c1-200 | tail

    # Judge: expect "llmCanister = <the LLM>", then "returned from addScoredResponse"
    dfx canister --network $NETWORK logs $SUBNET_0_1_JUDGE | grep -E "llmCanister = |returned from addScoredResponse|processSubmission error" | cut -c1-200 | tail

    # If a Judge LLM is broken, take it away from the Judge at once: every answer it gets is lost
    dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE remove_llm_canister "(record {canister_id = \"$LLM\"})"
```

# Cleaning LLMs (prompt cache files)

## Using a daily task

The cleaning of the LLMs is now done automatically on-chain by each LLM canister's
recurring prompt-cache cleanup timer (`cache_cleanup_start_timer`, armed after every upgrade).

## Manually, while the LLM is still online

This approach is deprecated.

```bash
    sscripts/cleanup_llm_promptcache_live.sh --network $NETWORK [--canister-id <canister-id>]
```

## Manually, while the LLM is offline

This approach is deprecated.

This script is used by `scripts/upgrade_llms.sh` which takes the LLM offline first:

```bash
    sscripts/cleanup_llm_promptcache.sh --network $NETWORK [--canister-id <canister-id>]
```


---

If you want to do it all manually, follow these steps:

```bash
    # set proper environment variables
    # Set & verify environment variables
    # from folder: funnAI
    NETWORK=prd
    source scripts/canister_ids-$NETWORK.env

    # verify
    echo "Using network type: $NETWORK"
    echo "SUBNET_0_1_GAMESTATE    : $SUBNET_0_1_GAMESTATE"
    echo "SUBNET_0_1_CHALLENGER   : $SUBNET_0_1_CHALLENGER"
    echo "SUBNET_0_1_SHARE_SERVICE: $SUBNET_0_1_SHARE_SERVICE"
    echo "SUBNET_0_1_JUDGE        : $SUBNET_0_1_JUDGE"

    # set the variables for the LLM you want to update
    llm=llm_<#>
    LLM="<canister-id>"

    # For Example:
    llm=llm_11
    LLM=$SUBNET_2_4_SHARE_SERVICE_LLM_11
    echo "llm = $llm"
    echo "LLM = $LLM"
    #
    # or:
    llm=llm_15
    LLM=$SUBNET_1_6_JUDGE_LLM_15
    echo "llm = $llm"
    echo "LLM = $LLM"

    # Follow the logs
    dfx canister --network $NETWORK logs $LLM --follow

    # Remove the LLM from the protocol
    # for Challenger
    dfx canister --network $NETWORK call $SUBNET_0_1_CHALLENGER    remove_llm_canister "(record {canister_id = \"$LLM\"})"
    # for ShareService
    dfx canister --network $NETWORK call $SUBNET_0_1_SHARE_SERVICE remove_llm_canister "(record {canister_id = \"$LLM\"})"
    # for Judge
    dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE         remove_llm_canister "(record {canister_id = \"$LLM\"})"

    # then upgrade
    # from folder: PoAIW/llms/xxx
    dfx canister --network $NETWORK status $llm | grep "Memory Size"
    dfx canister --network $NETWORK stop $llm
    dfx canister --network $NETWORK snapshot create $llm
    dfx deploy   --network $NETWORK $llm --mode upgrade
    dfx canister --network $NETWORK start $llm

    # Cleanup the prompt cache files
    # from folder: funnAI
    scripts/cleanup_llm_promptcache.sh --network $NETWORK --canister-id $LLM

    # Configure the LLM
    # from folder: PoAIW/llms/xxx
    dfx canister --network $NETWORK call $llm health
    dfx canister --network $NETWORK call $llm load_model '(record { args = vec {"--model"; "models/model.gguf"} })'
    dfx canister --network $NETWORK call $llm set_max_tokens '(record { max_tokens_query = 13 : nat64; max_tokens_update = 13 : nat64 })'
    dfx canister --network $NETWORK call $llm get_max_tokens
    dfx canister --network $NETWORK call $llm log_pause
    dfx canister --network $NETWORK call $llm chats_pause

    # Test operations manually (Copy/Paste all commands at once...)
    dfx canister --network $NETWORK call $llm new_chat '(record {
        args = vec {
            "--prompt-cache"; "prompt.cache";
            "--cache-type-k"; "q8_0";
        }
        })'
    dfx canister --network $NETWORK call $llm run_update '(record {
        args = vec {
            "--prompt-cache"; "prompt.cache"; "--prompt-cache-all";
            "--cache-type-k"; "q8_0";
            "--repeat-penalty"; "1.1";
            "--temp"; "0.6";
            "-sp";
            "-p"; "<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n<|im_start|>user\ngive me a short introduction to LLMs.<|im_end|>\n<|im_start|>assistant\n";
            "-n"; "1"
        }
        })'
    dfx canister --network $NETWORK call $llm recursive_dir_content_query  '(record {dir = ".canister_cache"; max_entries = 0 : nat64})' --output json
    dfx canister --network $NETWORK call $llm remove_prompt_cache '(record {
        args = vec {
            "--prompt-cache"; "prompt.cache"
        }
        })'
    dfx canister --network $NETWORK call $llm recursive_dir_content_update  '(record {dir = ".canister_cache"; max_entries = 0 : nat64})' --output json
    dfx canister --network $NETWORK call $llm filesystem_remove '(record {filename = ".canister_cache/chfec-vmrjj-vsmhw-uiolc-dpldl-ujifg-k6aph-pwccq-jfwii-nezv4-2ae/sessions"})'
    dfx canister --network $NETWORK call $llm filesystem_remove '(record {filename = ".canister_cache/chfec-vmrjj-vsmhw-uiolc-dpldl-ujifg-k6aph-pwccq-jfwii-nezv4-2ae"})'
    dfx canister --network $NETWORK call $llm filesystem_remove '(record {filename = ".canister_cache"})'
    dfx canister --network $NETWORK call $llm recursive_dir_content_query  '(record {dir = ".canister_cache"; max_entries = 0 : nat64})' --output json

    # Re-arm the in-memory timers (REQUIRED after every upgrade).
    # Both timers are in-memory only and are NOT auto-armed on upgrade.
    # (The upgrade_llms.sh / deploy_llm.sh scripts do this automatically.)
    # - cache_cleanup_start_timer : recurring prompt-cache cleanup
    # - cycle_balance_start_timer : recurring cycle-balance tracking
    #   (llama_cpp_canister >= v0.11.0). Without it, get_cycle_balance errors.
    dfx canister --network $NETWORK call $llm cache_cleanup_start_timer
    dfx canister --network $NETWORK call $llm cycle_balance_start_timer
```


# Delete snapshots

```bash
    # We have a script to delete ALL snapshots for either ALL protocol canisters or a specified canister-id
    scripts/delete_snapshots.sh --network $NETWORK --canister-types [all/protocol/mainers] [--canister-id <canister-id>] [--dry-run] [--workers N]

    # You can do it manually with:
    LLM="<canister-id>"
    # list & delete the snapshot
    dfx canister --network $NETWORK snapshot list   $LLM
    dfx canister --network $NETWORK snapshot delete $LLM     <snapshot-id>
    # verify memory
    dfx canister --network $NETWORK status $llm | grep "Memory Size"
```

# Upgrade the mAIners

> 🚨 **Close the marketplace before every upgrade or reinstall of mAIners**, also when you call
> `upgradeMainerControllerAdmin` or `reinstallMainerControllerAdmin` yourself. With a GameState of release-25 or
> older this is required. With a newer one, a purchase during the round can still fail, and the buyer then pays
> two ledger fees.
>
> 1. [Close the sale of new mAIners and the marketplace](#close-the-sale-of-new-mainers-and-the-marketplace), both
>    steps.
> 2. Upgrade or reinstall the mAIners.
> 3. Wait 5 minutes after the last call, so that a call that timed out has also reached the mAInerCreator.
> 4. Stop and start the mAInerCreator (`$SUBNET_0_1_MAINER_CREATOR`). It only stops once every upgrade it started
>    has ended. If the stop times out, one is still running: repeat the stop.
> 5. [Verify the health and the hash](#verify-mainers-health--hash) of each mAIner, and that its timer runs:
>    `#Running` in the GameState does not prove it. If one failed, find the error in the log of the mAInerCreator
>    and remove its cause, repeat the operation, then steps 3 to 5. If it fails again, stop and decide first how to
>    go on.
> 6. Open again what was open before.

> 🚨 **`upgrade_mainers.sh` cannot upgrade the ShareAgents on prd.** They have the mAInerCreator as
> their sole controller, so `dfx canister stop` and `snapshot create` fail with a bare
> authorization error. Nothing makes the maintainers controllers again at the moment: see
> [Controllers of the ShareAgents](#controllers-of-the-shareagents). Decide first how the
> fleet is to be upgraded.

> **dfx version note (2026-06-29):** the LLMs and ShareAgent mAIners now use **dfx 0.32.0** (pinned via `DFX_VERSION='0.32.0'` in each `PoAIW/llms/<x>/.env`); this is the version for the llama_cpp_canister v0.11.0 LLM upgrade. (They were previously on dfx 0.31.0 as of the 2026-04-16 mAIner upgrade/reinstall.) All other canisters (frontend, backend, and PoAIW protocol canisters) are still on **dfx 0.29.2** (pinned in `PoAIW/src/GameState/docker/docker-compose.yml`). Keep this mismatch in mind when regenerating declarations or reproducing wasm hashes — newer dfx versions emit different JS codegen (e.g. importing from `@icp-sdk/core/agent` instead of `@dfinity/agent`), which can break the frontend build if regenerated wholesale.

## IMPORTANT: Also upload wasm to mAInerCreator

The mAIners get `mainer_canister.wasm` of a PoAIW release, the same file as the ShareService controller. Copy it
to `PoAIW/src/mAInerCreator/files` and upload it to the mAInerCreator. The steps are in the section
[Upgrade](#upgrade) of the mAInerCreator: set its variables, download and check its files, and then take the steps
from "PROMOTE a release" on.

Check the compatibility before that. Only a controller can read the stable types of a mAIner, so use the
ShareService controller in its place. That is valid only while both run the same module hash, so do it before you
upgrade the ShareService: take the variables and the check from [its section](#upgrade-the-shareservice).

## How the upgrade installs the wasm (NOT `dfx deploy`)

Since 2026-08-20 `upgrade_mainers.py` drives the upgrade through the protocol
instead of `dfx deploy`:

```
GameState.upgradeMainerControllerAdmin({ canisterAddress })
  -> mAInerCreator.upgradeMainerctrl
     -> install_chunked_code of the wasm STORED ON mAInerCreator
```

What lands is therefore the wasm of the release, uploaded in
"IMPORTANT: Also upload wasm to mAInerCreator" above. **`dfx deploy` compiles
`src/Main.mo` with the local `moc`**, which produces a different hash that can
never match `--target-hash`. That is why the dfx path was removed for upgrades and
`--reinstall` now errors out.

Two behavioural consequences:

- The canister must be **Running** and **out of maintenance** when GameState is
  called. `upgradeMainerctrl` awaits `health()` plus `setMainerCanisterType`,
  `setGameStateCanisterId` and `setShareServiceCanisterId` on the mAIner *after*
  installing, and `health()` returns `#Err` while the maintenance flag is set.
  The script sequences this: the stop now only wraps the snapshot, then it starts
  the canister and clears maintenance before calling GameState.
- GameState forwards with `ignore`, so its `#Ok` means only *request accepted*.
  The module hash changing is the only real completion signal; the script polls
  `dfx canister info` for up to 10 minutes. A silent failure therefore shows up as
  a hash that never moves, not as an error.

`mAInerCreator` must be on a build that passes
`#upgrade(?{wasm_memory_persistence = ?#keep; ...})`. These canisters are built
with `--enhanced-orthogonal-persistence`, and for an EOP module the IC **requires**
that option - `#upgrade(null)` is rejected with `IC0504 Missing upgrade option`.
An older mAInerCreator passing `null` cannot upgrade any mAIner.

## Cycles accounting for a mAIner upgrade

This path costs GameState cycles that `dfx deploy` never did:

| leg | amount |
| ------------------------------------------------------------ | ---------------- |
| GameState -> mAInerCreator (`cyclesUpgradeMainerctrlGsMc`)    | (10 B + 1 B) x 1.10 = **12.1 B** |
| mAInerCreator -> mAIner (`cyclesUpgradeMainerctrlMcMainerctrl`) | 10 B |

`costUpgradeMainerCtrl` = 10 B, `costUpgradeMcMainerCtrl` = 1 B and `marginCost`
= 10% are compile-time defaults with **no setter**, so they are identical on every
network (`GameState/src/Main.mo:1449,1451,1548`). At ~750 mAIners that is roughly
**9 T** leaving GameState, which must come from the balance *above* the freezing
threshold:

```bash
dfx canister --network $NETWORK status $SUBNET_0_1_GAMESTATE | grep -Ei 'Freezing threshold|Idle cycles|^Balance'
```

```
freeze reserve = idle_cycles_per_day x (freezing_threshold_seconds / 86400)
spendable      = balance - freeze reserve
```

### Why the 10 B deposit does not trigger the 90% unofficial-topup penalty

The 10 B arrives via `IC0.deposit_cycles`, a **management-canister** call. It never
invokes the mAIner's code, so `addCycles()` does not run and
`officialCyclesBalance` is **not** credited (it is credited only for
`msg.caller == GameState`, `mAIner/src/Main.mo:162`). That is exactly the shape of
an owner's unofficial top-up, which `storeAndSubmitResponse` penalises at
`(actual - official) x (protocolOperationFeesCut x 9) / 100` = **90%** at the live
`feesCut` of 10.

It does not fire, purely because of **ordering**:

| | file |
| ---------------------------------------------------- | --------------------------------- |
| 1. `IC0.deposit_cycles` - the 10 B lands             | `mAInerCreator/src/Main.mo:1447` |
| 2. `install_code`, inside which `postupgrade()` runs  | `mAInerCreator/src/Main.mo:1491` |
| 3. `officialCyclesBalance := Cycles.balance() + INSTALL_CODE_REFUND_BUFFER` | `mAIner/src/Main.mo:2929` |

By step 3 the deposit is already part of `Cycles.balance()`, so it is absorbed into
the new baseline rather than becoming a gap.

🚨 **That `postupgrade` reset is load-bearing - do not remove it as redundant.**
Without it every mAIner would be penalised 90% of ~10 B on its next submission
(~6.8 T across 750 mAIners), for cycles the protocol itself deposited.

Expect two benign signals per mAIner in the script output:

- `officialCyclesBalance` jumping **~+843 B** - the 1 T `INSTALL_CODE_REFUND_BUFFER`
  less the ~300 B `install_code` prepay dip. It leaves official *above* actual,
  the safe direction, and self-corrects on the first successful submit via
  `officialCyclesBalance := currentCyclesBalance - cyclesToSend`.
- `Cycles.balance()` rising **~4.78 B** net, which the script flags as
  `WARNING: Cycles.balance() ROSE`. Expected on the `after install` sample: the
  10 B deposit less what the install itself spent.

## Topping up a mAIner: use the OFFICIAL flow, never `dfx wallet send`

A mAIner can hold a healthy-looking balance and still be unable to upgrade, because
the IC never spends into the **freezing reserve**:

```
freeze reserve = idle_cycles_per_day x (freezing_threshold_seconds / 86400)
spendable      = balance - freeze reserve
```

`install_code` needs roughly **300 B of spendable cycles**. On 2026-08-25
`qjfug-yiaaa-aaaaa-qbema-cai` failed with 578 B in the bank: 205 MB of memory drove a
339 B reserve, leaving 238.7 B, and the IC asked for 61.2 B more.

Two traps when judging whether a mAIner can upgrade:

- **Judge on `spendable`, not on `Balance`.** They diverge with memory size.
- **Model the state AFTER the snapshot the upgrade itself takes.** A snapshot counts
  toward `Memory Size` and is charged in the idle burn, so it inflates the reserve.
  Idle burn grows about **0.0255 B/day per MB**, i.e. ~0.77 B of reserve per MB at the
  standard 30-day threshold.

### Why not `dfx wallet send`

A direct `dfx wallet send` / `IC0.deposit_cycles` is a management-canister call. It
never runs the mAIner's `addCycles()`, so `officialCyclesBalance` is **not** credited.
The next `storeAndSubmitResponse` reads the gap as an owner's unofficial top-up and
burns **90%** of it (`(actual - official) x (protocolOperationFeesCut x 9) / 100` at the
live `feesCut` of 10).

An upgrade normally hides this, because `postupgrade` re-baselines
`officialCyclesBalance` afterwards. But a top-up done to rescue a **failed** upgrade
never reaches `postupgrade` - so there the penalty stands. The direct path is at its
most dangerous exactly when it is most needed.

### The official flow

```
icrc1_transfer  ICP -> GameState, memo = 0xAD || target_principal_bytes   (11 bytes)
       |  returns the ledger block index
GameState.topUpCyclesForAnyMainerAgent({ mainerAgentAddress; paymentTransactionBlockId })
       |  verifies the payment and the memo binding, applies the top-up bonus
GameState -> Cycles.add -> mAIner.addCycles()  ->  officialCyclesBalance += amount
```

`dfx` cannot send the transfer: the bound memo is 11 bytes, `dfx ledger transfer` takes
only an 8-byte Nat64, and `dfx canister call ... icrc1_transfer` mis-parses the blob
escapes past the ledger's 32-byte limit. `icp-py-core` encodes it correctly.

### One-time setup: a dedicated top-up identity

`icp-py-core` reads the private key directly, so this must NOT be a maintainer
identity. Create a dedicated hot key holding only a small balance:

```bash
dfx identity new funnai-topup --storage-mode plaintext
```

```bash
echo "principal : $(dfx --identity funnai-topup identity get-principal)"; echo "account-id: $(dfx --identity funnai-topup ledger account-id)"
```

Send ICP to the **account-id**. A couple of ICP is plenty - see the arithmetic below,
which works out at **~2.35 T of official cycles per ICP** on prd.

### What an ICP actually buys

Three factors, in this order:

```
credited = icp x cmc_rate x (1 - protocolOperationFeesCut/100) x (1 + bonus/100)
```

- **CMC rate** - `get_icp_xdr_conversion_rate`, ~1.74 T cycles/ICP.
- **Protocol cut, taken in ICP FIRST** - `protocolOperationFeesCut`, **10%**
  (`GameState/src/Main.mo:4864`: `amountToKeep = amount * protocolOperationFeesCut / 100`).
  Easy to miss: `cyclesForProtocol` is later set to 0 with the comment "Protocol
  already took its cut in ICP".
- **Top-up bonus, on what remains** - `getBonusCyclesTopupInPercent`, **50%** on prd
  (not the 10% code default).

Verified on testing 2026-08-26: 0.05 ICP at 1.7402 T/ICP credited exactly **117.5 B**
= `0.05 x 1.7402e12 x 0.9 x 1.5`. Omitting the cut predicts 130.5 B - 10% high, enough
to under-fund a computed top-up.

### The bonus is CONDITIONAL on GameState's own cycle balance

This is the one that would be baffling to hit cold. The bonus is not a fixed protocol
setting - it disappears when GameState has to mint cycles instead of spending its own:

```motoko
private func effectiveBonusCyclesTopupInPercent() : Nat {
    if (PROTOCOL_CYCLES_BALANCE_BUFFER > Cycles.balance()) { return 0; };
    bonusCyclesTopupInPercent
};
```

`handleIncomingFunds` branches on the same condition (`GameState/src/Main.mo:4897`):

| GameState `Cycles.balance()` | path | bonus |
| ---------------------------- | ---- | ----- |
| **>= buffer** | spends its own cycles (`amountToConvert = 0`) | **applied** |
| **< buffer** | converts the ICP via the CMC, `cyclesForMainer = cyclesReceived` | **none** |

So the same 1 ICP buys **~2.35 T** normally but only **~1.57 T** when GameState is below
its buffer - a third less, with nothing in the response to say why.

```bash
# both numbers, to see which side of the line the protocol is on
dfx canister --network $NETWORK call --query $SUBNET_0_1_GAMESTATE getProtocolCyclesBalanceBuffer
dfx canister --network $NETWORK status $SUBNET_0_1_GAMESTATE | grep -E '^Balance'
```

prd on 2026-08-26: buffer **100 T**, balance **7,344 T** - 73x above, so the bonus is
stable. It would take GameState losing 98.6% of its cycles to flip.

**No tooling change is needed for this.** `getBonusCyclesTopupInPercent` returns
`effectiveBonusCyclesTopupInPercent()`, not the raw setting, so it already reports 0 when
the protocol is below its buffer - and `scripts/official_topup.py` sizes payments from
whatever that query returns. Do NOT "fix" it by reading `bonusCyclesTopupInPercent`
directly, or top-ups would be sized 50% high exactly when the protocol is short.

> Note: `dfx ledger balance` refuses to run with a plaintext identity
> ("not stored securely"). Read it from the ledger instead - `icp-py-core` does not
> consult dfx's policy:
> ```bash
> dfx canister --network $NETWORK call --query ryjl3-tyaaa-aaaaa-aaaba-cai icrc1_balance_of "(record { owner = principal \"$(dfx --identity funnai-topup identity get-principal)\"; subaccount = null })"
> ```

Only the **transfer** uses this identity. The redeem call runs as whatever identity dfx
is currently using, because GameState binds the payment to the target mAIner via the
memo and never compares the payer to `msg.caller`. The maintainer identity is never
exported.

### Running a top-up

```bash
# from the folder: funnAI
conda activate funnAI

# Size the payment from the mAIner's own shortfall (recommended)
scripts/official_topup.sh --network $NETWORK --mainer <canister-id> --dry-run
scripts/official_topup.sh --network $NETWORK --mainer <canister-id>

# Or send an exact amount
scripts/official_topup.sh --network $NETWORK --mainer <canister-id> --icp 0.2
```

`upgrade_mainers.sh` calls the same code automatically: it tops up any mAIner whose
post-snapshot spendable is below the install requirement, and **pre-flights the whole
run** first - scanning every mAIner it is about to process, summing the ICP required,
and stopping with instructions if the top-up account is short. It stops rather than
discovering the shortfall at mAIner 400, because a mAIner that fails mid-rollout is
left with its timer stopped and its owner not earning.

### A payment whose top-up or creation failed

GameState redeems a payment once: it records the ledger block before any funds move. When
nothing moved, or when the mAIner did not accept the cycles of a FUNNAI top-up, it takes that
record back and the player can call again with the same block. After any other failure the
record stays, and each next call gets `Already redeemd ...`. An admin then settles it, with the
deploy identity, once the failed call has ended. All of these are update calls:

```bash
BLOCK=<ledger block of the payment>
IDENTITY=$(awk 'NF && substr($1,1,1) != "#" {print $1; exit}' .icp-identity)
: ${IDENTITY:?no deploy identity in .icp-identity}

# 1. Who redeemed it, when, and for what
dfx canister --identity $IDENTITY --network $NETWORK call $SUBNET_0_1_GAMESTATE getRedeemedTransactionBlockAdmin "(record { paymentTransactionBlockId = $BLOCK : nat64 })"

# 2. Did the player get it after all? Check the cycles of the mAIner, or the mAIners of the player.
#    Stop here if so, also when a creation left a mAIner with status Paid: that payment is done.

# 3. Make the payment redeemable again
dfx canister --identity $IDENTITY --network $NETWORK call $SUBNET_0_1_GAMESTATE removeRedeemedTransactionBlockAdmin "(record { paymentTransactionBlockId = $BLOCK : nat64 })"
```

A payment below the minimum for a top-up was never redeemed, so step 1 finds nothing. See "Minimum
payment for a mAIner top-up" in [README-prd-settings.md](README-prd-settings.md).

4. Redeem it again:
   - A top-up that the owner paid: `completeTopUpCyclesForMainerAgentAdmin`, with the block and
     the mAIner's entry. The player can also call again.
   - A top-up that someone else paid: `topUpCyclesForAnyMainerAgent`.
   - A creation: the player calls again.

Step 4 handles the payment a second time, so it takes ICP or cycles from GameState again: the
person runs it. What the first try did not deliver stayed with GameState. The exception is
ICP that reached the CMC without a `notify_top_up`: the log of GameState shows its block, and
`dfx ledger --identity $IDENTITY --network ic notify top-up <block> <GameState id>` turns it into
cycles for GameState.

## Using script

The following script is used to upgrade ALL or selected mAIners.

It puts the mAIner in MAINTENANCE mode and safely upgrades it.
A snapshot of the stopped canister before upgrade will be taken.
If something goes wrong with a canister, it will exit.
Just restore the canister from the snapshot, and run the script again.

The only errors seen so far is when the IC timed out. 
The script has been made robust against this using retry logic.

```bash
scripts/upgrade_mainers.sh --network [local|ic|testing|development|demo|prd] [--target-hash HASH] [--num NUM] [--mainer CANISTER_ID] [--user PRINCIPAL] [--dry-run] [--skip-preparation] [--ask-before-upgrade] [--reverse] [--deploy-with-yes] [--reinstall]

Options:
  --network NETWORK       Required. Network to upgrade mainers on
  --target-hash HASH      Optional. Target wasm hash to upgrade to (from 'dfx canister info <canister_id>')
  --num NUM               Optional. Number of mAIners to upgrade
  --mainer CANISTER_ID    Optional. Specific mAIner canister to upgrade
  --user PRINCIPAL        Optional. Principal ID of user whose mAIners to upgrade
  --dry-run               Optional. Run in dry-run mode without making changes
  --skip-preparation      Optional. Skip Step 1 preparation
  --ask-before-upgrade    Optional. Ask for confirmation before upgrading each canister
  --reverse               Optional. Process mainers in reverse order
  --deploy-with-yes       Optional. Will use: dfx deploy ... --yes
  --reinstall             Optional. Reinstall (`--mode reinstall`) instead of upgrade. WIPES all stable
                          state on each canister. Use after capping unbounded stable lists to reset
                          accumulated memory back to baseline. Mutually exclusive with `--target-hash`.

# Reinstall ONE mAIner first to verify, then roll out in batches:
scripts/upgrade_mainers.sh --network $NETWORK --reinstall --mainer $MAINER --dry-run
scripts/upgrade_mainers.sh --network $NETWORK --reinstall --mainer $MAINER
scripts/upgrade_mainers.sh --network $NETWORK --reinstall --num 10
# (Top-up of low-balance canisters happens automatically before each (re)install.)

# from the folder: funnAI
conda activate funnAI

# Option 1: Upgrade a specific mAIner of IConfucius
# -> eg: nkftb-zqaaa-aaaaa-qbbxa-cai is running at VeryHigh
MAINER=nkftb-zqaaa-aaaaa-qbbxa-cai
scripts/upgrade_mainers.sh --network $NETWORK --mainer $MAINER --ask-before-upgrade [--dry-run]
# -> It will print new wasm hash, which you set as the target hash for rest of deployment
TARGET_HASH=0x2dbae383acd69e45ee48c35d71c1af87ac8261876daa458beb62e46547ed587d  # Mar 22, 2026 (AdminRBAC for ChallengeQueue endpoints)
TARGET_HASH=0xf20306cea7159e1fe5a023e2a3b3b1b4acb795341b5a6f0cd3de0526866f649e  # Jan 15, 2026 (release-8; SNS)
TARGET_HASH=0xe7304d5490b6ad190bbebe14a1da8988e7a6e064afc697bdee90ffce902e67bc  # Nov 22, 2025 (release-4)
TARGET_HASH=0xad2c4545d533e4a01f81e9ec57c9bd16e1c5c358208ef8f9122f9c0e43ed547f  # Oct 25, 2025 (release-3)
TARGET_HASH=0x55ab6af1cdaf08ddd34776e7404aecd3eacba3b86ba03eb9196ddfd8113d50c2  # Oct 23, 2025 (release-2)
TARGET_HASH=0xf2a40400e1f0cc0896c976eb2efa7a902aff68266b69b4a6be0a077b022db819  # Oct 10, 2025 (release-1)
# By providing the target hash, the script will skip upgrade for mAIners already at that hash and healthy

# Upgrade 1 more mAIner of IConfucius on production network with confirmation prompt:
USER=xijdk-rtoet-smgxl-a4apd-ahchq-bslha-ope4a-zlpaw-ldxat-prh6f-jqe
scripts/upgrade_mainers.sh --network $NETWORK --user $USER --target-hash $TARGET_HASH --num 1 --ask-before-upgrade [--dry-run]

# Upgrade 2 more mAIners of IConfucius on production network, without confirmation prompt:
scripts/upgrade_mainers.sh --network $NETWORK --user $USER --target-hash $TARGET_HASH --num 2 [--dry-run]

# Upgrade ALL mAIners of IConfucius on production network without confirmation prompt:
scripts/upgrade_mainers.sh --network $NETWORK --user $USER --target-hash $TARGET_HASH [--dry-run]

# Upgrade 1 other mAIner on production network, with confirmation prompt:
scripts/upgrade_mainers.sh --network $NETWORK --num 1 --target-hash $TARGET_HASH [--dry-run]

# Upgrade 100 mainers on production network with target hash and without confirmation prompt:
scripts/upgrade_mainers.sh --network $NETWORK --num 100 --target-hash $TARGET_HASH [--dry-run]

# Upgrade ALL mainers on production network with target hash and without confirmation prompt:
scripts/upgrade_mainers.sh --network $NETWORK --target-hash $TARGET_HASH [--dry-run]
```

### Update Admin RBAC for mAIners

#### Using script

```bash
# To assign permissions (run for each maintainer principal)
scripts/update_admin_rbac_mainers.sh --network $NETWORK --principal $DEV1 [--action assign] [--dry-run]
scripts/update_admin_rbac_mainers.sh --network $NETWORK --principal $DEV2 [--action assign] [--dry-run]

# To revoke permissions
scripts/update_admin_rbac_mainers.sh --network $NETWORK --principal $DEV1 --action revoke [--dry-run]
```

#### Manual

```bash
MAINER=...
# verify which principals already have admin roles
dfx canister --network $NETWORK call $MAINER getAdminRoles
# grant #AdminUpdate to the maintainer principals (dev1, dev2)
dfx canister --network $NETWORK call $MAINER assignAdminRole '( record { "principal" = "'$DEV1'"; role = variant { AdminUpdate }; note = "Maintainer: dev1" } )'
dfx canister --network $NETWORK call $MAINER assignAdminRole '( record { "principal" = "'$DEV2'"; role = variant { AdminUpdate }; note = "Maintainer: dev2" } )'
# if needed, this is how you revoke permissions for a principal
# dfx canister --network $NETWORK call $MAINER revokeAdminRole '( "'$DEV1'")'
```

### Verify mAIners Health & Hash

After upgrade is completed, verify every mAIner is healthy and has correct module hash:

```bash
TARGET_HASH=0x...
scripts/get_mainers_health.sh --network $NETWORK --target-hash $TARGET_HASH
```

### Update the official mAIner wasm hash

Run this **after** the mAIner rollout has completed, against a mAIner that is
already on the new wasm. It records the hash GameState treats as canonical.

Doing it earlier - for example during the GameState upgrade, where this call used
to live - records the hash of a mAIner that has not been upgraded yet, and nothing
later re-derives it.

```bash
# Verify correct network & canister settings !
echo $NETWORK
echo $MAINER_SHARE_AGENT_0001   # an Admin owned test mAIner ShareAgent

# confirm it is already at the new hash before deriving from it
dfx canister --network $NETWORK info $MAINER_SHARE_AGENT_0001

dfx canister --network $NETWORK call $SUBNET_0_1_GAMESTATE deriveNewMainerAgentCanisterWasmHashAdmin "(record {address=\"$MAINER_SHARE_AGENT_0001\"; textNote=\"Protocol upgrade\"})"
```

> Note: the runtime wasm-hash check in `submitChallengeResponse` is currently
> patched out - the `IC0.canister_info` call is commented out and the hash hardcoded
> because the call takes ~30 seconds (`GameState/src/Main.mo` ~8012). So this records
> state that is not presently enforced. Do it anyway, so the value is correct for
> when that check is re-enabled.

### Delete mAIners snapshots

Delete snapshot of all the mAIners:

```bash
scripts/delete_snapshots.sh --network $NETWORK --canister-types mainers [--dry-run]
```

## Old approach

An individual mAIner agent can be upgraded with the following commands:

```bash
NETWORK=prd
source scripts/canister_ids-$NETWORK.env
MAINER="<canister-id>"

echo NETWORK = $NETWORK
echo SUBNET_0_1_MAINER_CREATOR = $SUBNET_0_1_MAINER_CREATOR
echo MAINER  = $MAINER

# first check the logs, and make sure the mAIner is not doing anything
dfx canister --network $NETWORK logs $MAINER --follow

# monitor the mAInerCreator
dfx canister --network $NETWORK logs $SUBNET_0_1_MAINER_CREATOR --follow

# stop the mAIner > snapshot it > start it > upgrade
# mAIner must be running during upgrade for the configuration steps
dfx canister --network $NETWORK stop $MAINER
dfx canister --network $NETWORK snapshot create $MAINER
dfx canister --network $NETWORK start $MAINER
dfx canister --network $NETWORK call game_state_canister upgradeMainerControllerAdmin "(record {canisterAddress = \"$MAINER\" })"

# verify everything looks good (timer should have been restarted)
dfx canister --network $NETWORK logs $MAINER

# if it does not look good, restore the snapshot
dfx canister --network $NETWORK snapshot list $MAINER
dfx canister --network $NETWORK snapshot load $MAINER <snapshot-id>

# if all good, delete the snapshot
dfx canister --network $NETWORK snapshot list   $MAINER
dfx canister --network $NETWORK snapshot delete $MAINER <snapshot-id>
```

# Troubleshooting

## Judge calls to GameState fail with #Err(Unauthorized)

This happens if you reinstall the judge in the `testing` or `demo` network.
The default GAME_STATE_CANISTER_ID is for the `prd` network. 

Verify the log file, what canister id is used.

If wrong, set it to the correct value with:

```bash
dfx canister --network $NETWORK call $SUBNET_0_1_JUDGE setGameStateCanisterId "(\"$SUBNET_0_1_GAMESTATE\")"
```