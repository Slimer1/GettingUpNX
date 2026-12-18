#pragma once
#include <windows.h>
#include <stdlib.h>
#include <stdio.h>
#undef near
#undef far
enum { DT_DIR = 4, DT_REG = 8 };
struct dirent { char d_name[260]; int d_type; };
typedef struct { HANDLE h; WIN32_FIND_DATAA d; bool first; struct dirent e; } DIR;
static inline DIR *opendir(const char *p)
{
    char s[600]; DIR *d = calloc(1, sizeof(DIR));
    snprintf(s, sizeof(s), "%s/*", p);
    d->h = FindFirstFileA(s, &d->d); d->first = true;
    if (d->h == INVALID_HANDLE_VALUE) { free(d); return NULL; }
    return d;
}
static inline struct dirent *readdir(DIR *d)
{
    if (!d->first && !FindNextFileA(d->h, &d->d)) return NULL;
    d->first = false;
    strcpy(d->e.d_name, d->d.cFileName);
    d->e.d_type = d->d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY ? DT_DIR : DT_REG;
    return &d->e;
}
static inline void closedir(DIR *d) { FindClose(d->h); free(d); }
