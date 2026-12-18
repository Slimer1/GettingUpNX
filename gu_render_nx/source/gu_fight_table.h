// What each kind of person can do in a fight: the animation of each move, in which frames it hits, how close he steps in
// and what can follow. How hard it hits, its damage, its range and how often it is chosen are not here: they come from the
// player's own game, the meshes\chars\common\a_*.csv of each level, when the level is loaded (gu_fight_load). Frames: 60 a second.
#pragma once
#include "gu_fight.h"

static GuAttack VANR[] = {
    { "ThugQuick_HookL", "vanr_hookl", 1.20f, 18, 24, 1, 0, 0, 0, 0, 65, 0, 0, 1, 30, { 1, -1, -1, -1 } },
    { "Thug_HookR", "vanr_hookr", 1.10f, 20, 24, 2, 0, 0, 0, 0, 60, 0, 0, 0, 32, { 2, -1, -1, -1 } },
    { "Thug_HookL_End", "vanr_hookl", 0.80f, 18, 24, 1, 0, 0, 0, 0, 70, 0, 0, 0, 51, { 3, -1, -1, -1 } },
    { "Thug_GroundPunchL", "vanr_groundpunchr", 1.00f, 9, 13, 1, 0, 0, 0, 0, 45, 0, 2, 1, 23, { 4, -1, -1, -1 } },
    { "Thug_GroundPunchR", "vanr_groundpunchr", 1.00f, 26, 32, 2, 0, 0, 0, 0, 45, 0, 2, 0, 0, { -1, -1, -1, -1 } },
    { "Thug_HookL", "vanr_hookl", 0.90f, 18, 24, 1, 0, 0, 0, 0, 65, 0, 0, 1, 30, { 1, -1, -1, -1 } },
    { "Thug_JumpIn_HookL", "vanr_jumpin_hookl", 0.90f, 13, 18, 1, 0, 0, 0, 0, 62, 0, 0, 1, 35, { 1, -1, -1, -1 } },
    { "Thug_KneeDropR", "cck_kneedrop", 1.00f, 43, 55, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack VANR_HEAVY[] = {
    { "Thug_Heavy_JabL", "s_leftsnapjab", 0.80f, 12, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 1, 2, -1, -1 } },
    { "Thug_Heavy_HookL", "vanr_hookl", 0.70f, 18, 24, 1, 0, 0, 0, 0, 70, 0, 0, 1, 30, { 2, -1, -1, -1 } },
    { "Thug_Heavy_HookR", "vanr_hookr", 0.70f, 18, 22, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "HeavyThug_UppercutL", "s_leftuppercut", 0.70f, 14, 20, 1, 0, 0, 0, 0, 62, 0, 0, 1, 26, { 1, -1, -1, -1 } },
    { "Thug_KneeDropR", "cck_kneedrop", 1.00f, 43, 55, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack VANR_BOSS[] = {
    { "VANRHvy_Weave_UpperR", "vanrhvy_weave_upperr", 1.00f, 4, 10, 2, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Thug_KneeDropR", "cck_kneedrop", 1.00f, 43, 55, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "VanR_Tackle_Attempt", "c1_tackle_attempt", 1.10f, 20, 30, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Mini_Heavy_HookL", "vanr_hookl", 0.70f, 18, 24, 1, 0, 0, 0, 0, 70, 0, 0, 1, 30, { 4, -1, -1, -1 } },
    { "Mini_Heavy_HookR", "vanr_hookr", 0.70f, 18, 22, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Mini_Heavy_JabL", "s_leftsnapjab", 0.80f, 12, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 4, -1, -1, -1 } },
};

static GuAttack GUARD[] = {
    { "CCK_PalmStrikeR", "tr_rightpalmstrike", 0.60f, 25, 33, 2, 0, 0, 0, 0, 55, 0, 0, 1, 38, { 1, -1, -1, -1 } },
    { "CCK_HookL", "tr_hookl", 1.00f, 17, 28, 1, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "CCK_JabL", "s_leftsnapjab", 0.80f, 13, 21, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 3, -1, -1, -1 } },
    { "CCK_RibShotR", "s_rightribshot", 1.00f, 15, 24, 2, 0, 0, 0, 0, 60, 0, 0, 0, 32, { 4, -1, -1, -1 } },
    { "CCK_KneeL", "s_leftkneethrust", 1.10f, 25, 35, 4, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_KickL", "tr_runkick_front", 1.00f, 28, 40, 4, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_RunKickL", "tr_runkick_front", 1.20f, 29, 39, 4, 0, 0, 0, 0, 100, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_GroundKneeR", "cck_kneedrop", 0.90f, 43, 55, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_GroundStompR", "cck_copstomp", 1.00f, 43, 51, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_Tackle_Attempt", "c1_tackle_attempt", 1.00f, 20, 41, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack GUARD_HEAVY[] = {
    { "OGH_GunPush", "ogh_gunpush", 1.00f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 50, { 1, -1, -1, -1 } },
    { "OGH_GunButtOverhead", "ogh_gunupper", 1.00f, 0, 0, 0, 0, 0, 0, 0, 65, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "OGH_GunButtMid", "ogh_gunbutt", 0.80f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_KickL", "tr_runkick_front", 1.00f, 28, 40, 4, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_GroundStompR", "cck_copstomp", 1.00f, 43, 51, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack SILVER[] = {
    { "CCK_JabL", "s_leftsnapjab", 0.80f, 13, 21, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 1, -1, -1, -1 } },
    { "CCK_RibShotR", "s_rightribshot", 1.00f, 15, 24, 2, 0, 0, 0, 0, 60, 0, 0, 0, 32, { 2, -1, -1, -1 } },
    { "CCK_KneeL", "s_leftkneethrust", 1.10f, 25, 35, 4, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "SGL_BackHandL", "tr_leftpunch", 0.90f, 15, 24, 3, 0, 0, 0, 0, 80, 0, 0, 1, 32, { 4, 5, -1, -1 } },
    { "SGL_KickL", "tr_runkick_front", 1.00f, 28, 40, 4, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "SGL_KneeL", "s_leftkneethrust", 1.10f, 25, 35, 4, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "SGL_RibShotR", "s_rightribshot", 1.00f, 15, 24, 2, 0, 0, 0, 0, 60, 0, 0, 1, 25, { 4, 5, -1, -1 } },
    { "CCK_GroundStompR", "cck_copstomp", 1.00f, 43, 51, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_Tackle_Attempt", "c1_tackle_attempt", 1.00f, 20, 41, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack SILVER_HEAVY[] = {
    { "SGH_Gun_Side_Smash", "sgh_gun_side_smash", 1.10f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "SGH_Gun_Headbash", "sgh_gun_headbash", 0.80f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "SGH_Gun_Shove", "ogh_gunpush", 1.00f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 50, { 0, -1, -1, -1 } },
    { "SGH_Kick", "wbl_lungekick_r", 0.50f, 25, 33, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_GroundStompR", "cck_copstomp", 1.00f, 43, 51, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack MANFRED[] = {
    { "Manf_Twistkick", "mn_twist_kick_2", 1.00f, 25, 33, 8, 0, 0, 0, 0, 60, 0, 0, 1, 30, { 1, -1, -1, -1 } },
    { "Manf_Pistolwhip", "mn_pistol_whip", 1.00f, 46, 50, 2, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_JabL", "s_leftsnapjab", 0.80f, 13, 21, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 3, -1, -1, -1 } },
    { "CCK_RibShotR", "s_rightribshot", 1.00f, 15, 24, 2, 0, 0, 0, 0, 60, 0, 0, 0, 32, { 4, -1, -1, -1 } },
    { "CCK_KneeL", "s_leftkneethrust", 1.10f, 25, 35, 4, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "CCK_GroundKneeR", "cck_kneedrop", 0.90f, 43, 55, 8, 0, 0, 0, 0, 55, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack GABE[] = {
    { "Gabe_BackhandL", "tr_leftpunch", 0.80f, 19, 25, 1, 0, 0, 0, 0, 60, 0, 0, 1, 25, { 1, -1, -1, -1 } },
    { "Gabe_SweepR", "gab_sweepr", 1.10f, 18, 25, 8, 0, 0, 0, 0, 50, 0, 0, 1, 40, { 2, 3, -1, -1 } },
    { "Gabe_BackhandL_End", "tr_leftpunch", 0.80f, 19, 25, 1, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Gabe_NutKickR", "tr_kickmidr", 0.80f, 12, 18, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Gabe_SpinBackhandR", "gab_backhandr", 0.80f, 28, 35, 2, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Stomp", "cck_copstomp", 1.20f, 42, 51, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack SHANNA[] = {
    { "SR_SpinKick", "sr_spinkick", 1.00f, 0, 0, 8, 0, 0, 0, 0, 80, 0, 0, 1, 28, { 1, -1, -1, -1 } },
    { "SR_JumpKick", "sr_jumpkick", 1.00f, 0, 0, 4, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "SR_AxeKickLBent", "sr_axekick", 1.00f, 0, 0, 4, 0, 0, 0, 0, 60, 0, 0, 1, 43, { 0, -1, -1, -1 } },
    { "SR_JumpF_Open", "sr_jumpf", 0.90f, 13, 18, 2, 0, 0, 0, 0, 90, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "RoundHouseL", "tr_roundhousel", 0.80f, 0, 0, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "SR_Charge_Open", "sr_jumpf", 0.90f, 13, 18, 2, 0, 0, 0, 0, 90, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack VS_BOSS[] = {
    { "VSB_L_Overhead_SlashB", "vsb_l_overhead_slash", 1.10f, 14, 23, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 1, -1, -1, -1 } },
    { "VSB_GuardBreakR", "vsb_guardbreakr", 1.00f, 33, 41, 2, 0, 0, 0, 0, 50, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VSB_Overhead_Crack", "vsb_r_overhead_crack", 1.00f, 14, 18, 2, 0, 0, 0, 0, 80, 0, 0, 1, 21, { 3, -1, -1, -1 } },
    { "VSB_L_Overhead_Slash", "vsb_l_overhead_slash", 1.10f, 14, 23, 1, 0, 0, 0, 0, 60, 0, 0, 0, 24, { 4, -1, -1, -1 } },
    { "VSB_Spin_Swipe", "vsb_r_spin_swipe", 1.00f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VSB_LungeStab", "vsb_r_lungestab", 0.90f, 30, 41, 2, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "VSB_ShoulderCharge", "vs_shouldercharge", 0.80f, 23, 47, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "VSB_JabL", "s_leftsnapjab", 0.80f, 13, 21, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 8, -1, -1, -1 } },
    { "VSB_PalmR", "tr_rightpalmstrike", 1.35f, 25, 34, 2, 0, 0, 0, 0, 60, 0, 0, 0, 49, { 9, -1, -1, -1 } },
    { "VSB_HookL_End", "vanr_hookl", 1.00f, 18, 24, 1, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VSB_LungeL", "vs_lungel", 0.90f, 8, 16, 1, 0, 0, 0, 0, 60, 0, 0, 1, 21, { 11, 12, -1, -1 } },
    { "VSB_LungeL2", "vs_lungel", 1.00f, 8, 16, 1, 0, 0, 0, 0, 60, 0, 0, 0, 24, { 12, -1, -1, -1 } },
    { "VSB_FlailR", "wbl_flailr", 1.00f, 18, 23, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VSB_KickFrontR", "tr_kick_front", 1.10f, 25, 32, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "VSB_Overhand_R", "vs_overhand_r", 1.00f, 18, 26, 2, 0, 0, 0, 0, 60, 0, 0, 1, 38, { 15, -1, -1, -1 } },
    { "VSB_ChestKickL", "vs_chestkickl", 0.80f, 28, 35, 4, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
};

static GuAttack MIKE[] = {
    { "WM_BigSlap", "wm_bigslap", 1.20f, 29, 35, 2, 0, 0, 0, 0, 60, 0, 0, 1, 47, { 1, -1, -1, -1 } },
    { "WM_BitchSlap", "wm_bitchslap", 1.10f, 24, 29, 2, 0, 0, 0, 0, 65, 0, 0, 0, 44, { 2, -1, -1, -1 } },
    { "WM_OverhandSlap", "wm_overhandslap", 1.00f, 26, 32, 2, 0, 0, 0, 0, 75, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "WM_PowerShove", "wm_powershove", 1.10f, 23, 32, 1, 0, 0, 0, 0, 90, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "WM_ButtStomp", "wm_buttstomp", 1.10f, 37, 50, 12, 0, 0, 0, 0, 85, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "WM_BitchSlapB", "wm_bitchslap", 1.60f, 24, 29, 2, 0, 0, 0, 0, 65, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "WM_LowKick", "sp_lowkick", 1.10f, 0, 0, 4, 0, 0, 0, 0, 75, 0, 0, 1, 40, { 3, -1, -1, -1 } },
    { "WM_ShoulderCharge", "vs_shouldercharge", 0.80f, 23, 47, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack SPLEEN[] = {
    { "SweepR", "sp_mach_sweep", 1.00f, 0, 0, 2, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "StabR", "sp_mach_stabr", 1.00f, 0, 0, 2, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "LowKick", "sp_lowkick", 1.10f, 0, 0, 4, 0, 0, 0, 0, 70, 0, 0, 1, 41, { 1, 3, 4, -1 } },
    { "SP_Mach_Swing", "tr_twohand_swing", 1.00f, 24, 36, 3, 0, 0, 0, 0, 68, 0, 0, 0, 41, { 4, 5, -1, -1 } },
    { "RibBreak", "sp_ribbreak", 1.00f, 0, 0, 2, 0, 0, 0, 0, 65, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "SP_Mach_ChopChop", "tr_twohand_swing", 1.00f, 24, 42, 2, 0, 0, 0, 0, 70, 0, 0, 0, 42, { 0, -1, -1, -1 } },
    { "SP_JumpIn_HookL", "vanr_jumpin_hookl", 0.90f, 13, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 29, { 5, 1, -1, -1 } },
};

static GuAttack KRY[] = {
    { "Kry1_JabL", "s_leftsnapjab", 0.80f, 12, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 1, -1, -1, -1 } },
    { "Kry1_HookR", "vanr_hookr", 0.90f, 20, 24, 2, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "ClearOut_ChestShove", "tr_ho", 0.80f, 15, 25, 3, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Kry1_AxeHandle_stunner", "kry1_axehandle_stunner", 1.00f, 38, 47, 3, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Kry_HeadKick", "kry_headkick", 1.20f, 49, 58, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack JANITOR[] = {
    { "Jan_RollerWhack", "jan_rollerwhack", 1.00f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack DIP[] = {
    { "JabL", "s_leftsnapjab", 1.00f, 13, 17, 1, 0, 0, 0, 0, 60, 0, 0, 1, 22, { 1, -1, -1, -1 } },
    { "JabR", "tr_jabr", 1.00f, 8, 12, 2, 0, 0, 0, 0, 65, 0, 0, 0, 21, { 2, 3, 4, 6 } },
    { "BeltSweep", "dip_beltlow", 1.00f, 46, 54, 2, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "UppercutR", "dip_uppercutr", 1.10f, 28, 32, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "BeltMid", "dip_beltmid", 1.20f, 27, 35, 2, 0, 0, 0, 0, 62, 0, 0, 0, 61, { 5, -1, -1, -1 } },
    { "Dip_Charge", "tr_run", 1.20f, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "BackhandR", "tr_backhandr", 1.20f, 25, 30, 2, 0, 0, 0, 0, 60, 0, 0, 0, 35, { 4, 7, -1, -1 } },
    { "PunchR", "dip_punchr", 0.55f, 25, 32, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Stomp", "cck_copstomp", 1.20f, 42, 51, 8, 0, 0, 0, 0, 70, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "BeltGround", "dip_beltground", 1.00f, 38, 44, 2, 0, 0, 0, 0, 80, 0, 2, 1, 70, { 10, -1, -1, -1 } },
    { "BeltGround2", "dip_beltground", 1.20f, 38, 44, 2, 0, 0, 0, 0, 80, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack MEAT[] = {
    { "Push", "mw_pushmeat", 0.50f, 18, 24, 3, 0, 0, 0, 0, 65, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "BackhandL", "tr_leftpunch", 0.70f, 19, 25, 1, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Ground_StompR", "cck_copstomp", 0.90f, 42, 51, 8, 0, 0, 0, 0, 65, 0, 2, 1, 0, { -1, -1, -1, -1 } },
    { "MeatHook_SwipeR", "tr_flail_swiper", 0.70f, 20, 32, 2, 0, 0, 0, 0, 80, 0, 0, 1, 36, { 4, -1, -1, -1 } },
    { "MeatHook_UppercutR", "tr_flail_backhanduppercutr", 1.10f, 23, 29, 2, 0, 0, 0, 0, 80, 0, 0, 0, 41, { 5, -1, -1, -1 } },
    { "MeatHook_Sweep", "mw_hook_ender", 0.90f, 36, 42, 2, 0, 0, 0, 0, 80, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "MWL_HookR", "vanr_hookr", 0.90f, 20, 24, 2, 0, 0, 0, 0, 80, 0, 0, 1, 34, { 7, -1, -1, -1 } },
    { "MWL_UppercutL", "s_leftuppercut", 0.70f, 14, 20, 1, 0, 0, 0, 0, 65, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "MWL_HookL", "vanr_hookl", 0.90f, 18, 24, 1, 0, 0, 0, 0, 80, 0, 0, 1, 30, { 9, -1, -1, -1 } },
    { "MWL_FlailR", "wbl_flailr", 1.00f, 18, 23, 2, 0, 0, 0, 0, 90, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "MWL_BallKick", "wbl_ballkick", 0.90f, 17, 26, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "MWL_KneeDropR", "cck_kneedrop", 1.00f, 43, 55, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack WELDER[] = {
    { "Welder_GutL", "we_gutl", 1.10f, 0, 0, 1, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Welder_HookL", "tr_hookl", 0.50f, 0, 0, 1, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Welder_Clothesline", "wbl_lungeclothesline_l", 0.70f, 0, 0, 1, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack CHIEF[] = {
    { "JabL", "s_leftsnapjab", 1.00f, 13, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 25, { 1, -1, -1, -1 } },
    { "RibShotR", "s_rightribshot", 1.00f, 17, 21, 2, 0, 0, 0, 0, 50, 0, 0, 0, 25, { 2, -1, -1, -1 } },
    { "KneeL", "s_leftkneethrust", 1.00f, 28, 33, 4, 0, 0, 0, 0, 60, 0, 0, 0, 33, { 3, -1, -1, -1 } },
    { "OverhandR", "vs_overhand_r", 0.70f, 18, 23, 2, 0, 0, 0, 0, 80, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "LowKickL", "sp_lowkick", 1.10f, 0, 0, 4, 0, 0, 0, 0, 80, 0, 0, 1, 42, { 5, -1, -1, -1 } },
    { "PunchR", "dip_punchr", 0.80f, 25, 32, 2, 0, 0, 0, 0, 50, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "GroundStompR", "cck_copstomp", 1.00f, 45, 53, 8, 0, 0, 0, 0, 60, 0, 2, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack DOG[] = {
    { "Dog_BiteG", "dg_bite", 0.70f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Dog_Bite", "dg_bite", 0.70f, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack VANDAL_SQUAD[] = {
    { "VS_JabL", "s_leftsnapjab", 0.80f, 13, 21, 1, 0, 0, 0, 0, 60, 0, 0, 1, 24, { 1, -1, -1, -1 } },
    { "VS_PalmR", "tr_rightpalmstrike", 1.35f, 25, 34, 2, 0, 0, 0, 0, 60, 0, 0, 0, 49, { 2, -1, -1, -1 } },
    { "VS_GuardBreakR", "vs_guardbreakr", 1.00f, 33, 41, 2, 0, 0, 0, 0, 50, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VS_LungeL", "vs_lungel", 1.10f, 8, 16, 1, 0, 0, 0, 0, 60, 0, 0, 1, 21, { 4, 6, -1, -1 } },
    { "VS_LungeL2", "vs_lungel", 1.00f, 8, 16, 1, 0, 0, 0, 0, 60, 0, 0, 0, 24, { 5, -1, -1, -1 } },
    { "VS_JabR", "tr_rightjab", 0.90f, 12, 17, 2, 0, 0, 0, 0, 55, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VS_LungeL3", "vs_lungel", 1.00f, 8, 16, 1, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VS_ShoulderCharge", "vs_shouldercharge", 0.80f, 23, 47, 3, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "VS_Overhand_R", "vs_overhand_r", 1.10f, 18, 26, 2, 0, 0, 0, 0, 70, 0, 0, 1, 38, { 9, -1, -1, -1 } },
    { "VS_ChestKickL", "vs_chestkickl", 0.80f, 28, 35, 4, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "VS_GuardBreakChase", "vs_guardbreakr", 1.10f, 33, 41, 2, 0, 0, 0, 0, 50, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "VS_KickFrontR", "tr_kick_front", 1.10f, 25, 32, 8, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack SECURITY[] = {
    { "Security_FlashlightWindup", "security_flashlightwindup", 1.10f, 34, 38, 2, 0, 0, 0, 0, 60, 0, 0, 1, 43, { 1, -1, -1, -1 } },
    { "SCY_FlashlightWindup_Combo", "scy_flashlightwindup_combo", 1.00f, 45, 53, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "SCY_UppercutL", "s_leftuppercut", 1.00f, 14, 20, 1, 0, 0, 0, 0, 60, 0, 0, 1, 20, { 0, -1, -1, -1 } },
};

static GuAttack WORKBUM[] = {
    { "WB_OverhandR", "tr_superbrass_r", 1.10f, 25, 36, 3, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "WB_LungeKick", "wbl_lungekick_r", 1.00f, 25, 33, 8, 0, 0, 0, 0, 62, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "WBL_Heavy_JabL", "s_leftsnapjab", 0.80f, 12, 18, 1, 0, 0, 0, 0, 60, 0, 0, 1, 26, { 3, -1, -1, -1 } },
    { "WB_UppercutR", "wbl_flailr", 1.00f, 18, 23, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "WB_Clothesline", "wbl_lungeclothesline_l", 1.00f, 25, 36, 1, 0, 0, 0, 0, 60, 0, 0, 1, 0, { -1, -1, -1, -1 } },
};

static GuAttack CONWORKER[] = {
    { "Wrench_Attack1", "tr_twohand_swing", 1.00f, 25, 33, 1, 0, 0, 0, 0, 60, 0, 0, 1, 38, { 1, -1, -1, -1 } },
    { "Wrench_Attack2", "tr_twohand_smash", 1.00f, 24, 36, 1, 0, 0, 0, 0, 65, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Wrench_Attack3", "tr_twohand_ender", 0.70f, 28, 35, 1, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "Wrench_Attack3b", "tr_twohand_ender", 0.70f, 28, 35, 1, 0, 0, 0, 0, 80, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "LowKickR", "tr_kick_front", 1.20f, 0, 0, 8, 0, 0, 0, 0, 70, 0, 0, 1, 0, { -1, -1, -1, -1 } },
    { "ClearOut_ChestShove", "tr_ho", 0.80f, 15, 25, 3, 0, 0, 0, 0, 80, 0, 0, 1, 36, { 1, -1, -1, -1 } },
};

static GuAttack TRANE[] = {
    { "JabR", "tr_jabr", 0.80f, 9, 12, 2, 0, 0, 0, 0, 55, 0, 0, 0, 12, { 1, 2, 14, 4 } },
    { "BackKickR", "tr_backkickr", 1.00f, 23, 28, 8, 0, 0, 0, 0, 70, 0, 0, 0, 40, { 2, 15, 3, -1 } },
    { "BackBackhandR", "tr_backbackhandr", 1.10f, 9, 12, 2, 0, 0, 0, 0, 65, 0, 0, 0, 12, { 1, 3, 15, 14 } },
    { "SnapKickL", "tr_newsnapkickl_2", 1.00f, 16, 24, 12, 0, 0, 0, 0, 70, 0, 0, 0, 27, { 1, 2, 4, 14 } },
    { "HookL", "tr_newhookl", 1.00f, 19, 25, 1, 0, 0, 0, 0, 50, 0, 0, 0, 29, { 5, 6, 7, 8 } },
    { "Power_SpinKickL", "tr_enderspinkick_l", 1.10f, 33, 41, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "JPower_AxeHandle", "tr_powerspinaxehandle", 1.00f, 41, 46, 3, 0, 0, 0, 0, 90, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Power_HandKickR", "tr_powerhandkickr", 0.80f, 18, 26, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Power_SideAxeHandle", "tr_powerpunch", 1.00f, 27, 32, 3, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Power_FrontRoundhouseR", "tr_powerroundhousel", 0.90f, 15, 23, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "Power_UppercutR", "tr_poweruppercutr", 0.70f, 15, 20, 2, 0, 0, 0, 0, 60, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "KickEnder", "tr_newkickender_2", 1.00f, 27, 33, 8, 0, 0, 0, 0, 68, 0, 0, 0, 0, { -1, -1, -1, -1 } },
    { "UppercutR", "tr_newuppercutr", 0.80f, 11, 15, 2, 0, 0, 0, 0, 78, 0, 0, 0, 47, { 13, -1, -1, -1 } },
    { "GroundKickL", "tr_groundkickl", 0.80f, 22, 26, 8, 0, 0, 0, 0, 70, 0, 2, 0, 0, { -1, -1, -1, -1 } },
    { "SideKickR", "tr_newsidekickr_2", 1.20f, 16, 24, 8, 0, 0, 0, 0, 55, 0, 0, 0, 31, { 2, 1, 5, 6 } },
    { "CrossR", "tr_crossr", 1.00f, 15, 19, 2, 0, 0, 0, 0, 68, 0, 0, 0, 23, { 1, 2, 14, 4 } },
    { "DogCrossR", "tr_crossr", 1.00f, 15, 19, 2, 0, 0, 0, 0, 68, 0, 1, 0, 23, { 13, 1, 2, 14 } },
    { "DogSlap", "tr_bitchslap", 1.20f, 23, 28, 2, 0, 0, 0, 0, 57, 0, 1, 0, 0, { -1, -1, -1, -1 } },
    { "GroundPunchR", "tr_groundpunchr", 1.20f, 31, 37, 2, 0, 0, 0, 0, 50, 0, 2, 0, 35, { 13, 19, 20, -1 } },
    { "GroundPunchL", "tr_groundpunchr", 1.10f, 53, 83, 3, 0, 0, 0, 0, 40, 0, 2, 0, 58, { 13, 20, -1, -1 } },
    { "GroundPunchR_2", "tr_groundpunchr", 0.90f, 77, 83, 2, 0, 0, 0, 0, 40, 0, 2, 0, 0, { -1, -1, -1, -1 } },
};
