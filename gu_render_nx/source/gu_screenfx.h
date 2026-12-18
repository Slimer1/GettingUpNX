// Screen effects: what is laid over the whole picture.
//   levels\sfx\global_sfx.xbl_xml and levels\sfx\<level>_sfx.xbl_xml (TXMLSpecialFXManager, XMLSpecialFXSerializer.h)
// Each list has two groups: "Global", set when the level starts, and "Triggerable", set later by name. An entry is
// a kind (Bloom, Fog, Feedback, ClosedCircuitTV, RadialBlur, FullScreenBlur, FullScreenFade, HeatHaze, DepthBlur),
// a name, how many seconds it takes, whether it switches its kind on or off, and the kind's values. Only one of each
// kind is on at a time: setting another takes its place.
// Set by IXMLSpecialFXTrigger things ("SFX_ClosedCircuitTV:GRAIN"), and by the game itself: Global-Death_* when Trane
// goes down, Global-Death_Off when he is back, Global-Graffiti_* while he tags, Global-EndLevel* at the end.
// The weather (WeatherRain, WeatherSnow, WeatherFog: smoke) is read here and drawn by gu_weather.c.
// DepthBlur is read but not drawn: every entry in the levels switches it off, and the game reads nothing of it but its
// ramp time (FUN_000fb640), so the Xbox never shows it either.
// Portable: uses gu_gpu and gu_texture only.
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include "gu_pak.h"
#include "gu_level.h"
#include "gu_weather.h"

// level: the level's own list, or NULL; records: the level's pak (the global list and the noise pictures are in it)
void gu_screenfx_load(const GuPakRecord *records, int count, const void *level, size_t levelSize);
void gu_screenfx_free(void);
// "SFX_Bloom:TriggerBloom", "Bloom:TriggerBloom" or just "TriggerBloom". False if there is none of that name
bool gu_screenfx_set(const char *name);
void gu_screenfx_step(float seconds);
// The fog to draw with: the level's own, unless a Fog entry has been set
void gu_screenfx_fog(const GuLevelFog *level, GuLevelFog *out);
// Over the finished world, before the words and the map
void gu_screenfx_draw(void);
// How many entries were read, and which kinds are on now (bit per kind, as listed above), for the check
int  gu_screenfx_count(void);
unsigned gu_screenfx_on(void);
// The weather now: which 0 rain, 1 snow, 2 smoke. False if it is not falling. The textures are filled in either way
bool gu_screenfx_weather(int which, GuWeatherNow *out);
