// Weather: rain, snow and smoke falling or drifting around the camera.
//   F:\Slayer\Engine\EScene\sceneWeatherMgr.cpp, sceneWeatherRain.cpp, sceneWeatherSnow.cpp
// The levels' _sfx lists switch it on and off (gu_screenfx.h: WeatherRain, WeatherSnow, WeatherFog). Each has how much
// falls, at least how much, how often that changes, and a wind that turns every so often. The pictures come from the
// list's WeatherTextures entry. Drops and flakes stop at the first thing below the sky, so it stays dry under roofs:
// the game keeps a grid of that (stdGlobalWeatherGrid.h), so does this, filled a few cells each frame.
// Portable: uses gu_gpu and gu_collide only.
#pragma once
#include <stdbool.h>
#include "gu_collide.h"

enum {                          // where gu_screenfx puts each value
    GU_WEATHER_AMOUNT, GU_WEATHER_LEAST, GU_WEATHER_CHANGE_MIN, GU_WEATHER_CHANGE_MAX,
    GU_WEATHER_WIND, GU_WEATHER_WIND_STRENGTH, GU_WEATHER_WIND_MIN, GU_WEATHER_WIND_MAX,
    GU_WEATHER_FOG, GU_WEATHER_FOG_ON, GU_WEATHER_VALUES
};
enum { GU_WEATHER_SNOW_TEX, GU_WEATHER_RAIN_TEX, GU_WEATHER_SHEET_TEX, GU_WEATHER_SPLASH_TEX, GU_WEATHER_FOG_TEX, GU_WEATHER_TEXTURES };

typedef struct {
    float v[GU_WEATHER_VALUES];
    float shown;                // 0 to 1, while it comes or goes
    const char *sound;          // rain: such as "amb_rainlight.wav", or "" / NULL
    int   texture[GU_WEATHER_TEXTURES];
} GuWeatherNow;

void gu_weather_clear(void);                                    // a new level
void gu_weather_step(float seconds);
// After the world, with its depth, before heat haze. toView: the camera's, for which way is across
void gu_weather_draw(const GuCollide *c, const float *toScreen, const float *toView, const float *eye);
// Over the finished picture: the rain running down in sheets
void gu_weather_draw_screen(void);
// The rain's loop now and how loud, 0 to 1, for the sound. NULL if none
const char *gu_weather_sound(float *loud);
int  gu_weather_count(void);                                    // drops, flakes and puffs drawn last, for the check
