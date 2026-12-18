// Checks the menu's readers: <program> <game folder> <folder of .xbl_xml files, or a file>...
// Then again with damaged copies, to see that they are refused without harm (build it with /fsanitize=address).
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../menu/gu_screen.h"
#include "../menu/gu_strings.h"
static void *load(const char *n, size_t *size)
{
    FILE *f = fopen(n, "rb"); if (!f) return NULL;
    fseek(f, 0, SEEK_END); *size = (size_t)ftell(f); rewind(f);
    void *p = malloc(*size + 1); fread(p, 1, *size, f); fclose(f); return p;
}
static int count(GuItem **i, int n) { int c = n; for (int k = 0; k < n; k++) c += count(i[k]->child, i[k]->children); return c; }
int main(int argc, char **argv)
{
    size_t size; char n[600]; int good = 0, accepted = 0, tried = 0;
    for (int i = 2; i < argc; i++) {
        unsigned char *p = load(argv[i], &size); GuScreen s;
        if (!p) continue;
        bool ok = gu_screen_parse(p, size, &s);
        if (ok) { printf("%-24s %5d items\n", s.name, count(s.item, s.items)); good++; gu_screen_free(&s); }
        else printf("%-60s %s\n", argv[i], s.problem);
        for (int k = 0; k < 300; k++) {
            size_t m = k % 3 ? size : (size_t)rand() % (size + 1);
            unsigned char *q = malloc(m ? m : 1); memcpy(q, p, m);
            for (int z = 0; z < 1 + k % 5 && m; z++) q[((size_t)rand() << 10 ^ (size_t)rand()) % m] = (unsigned char)(k % 2 ? rand() : 255);
            tried++;
            if (gu_screen_parse(q, m, &s)) { accepted++; gu_screen_free(&s); }
            free(q);
        }
        free(p);
    }
    printf("%d screens good; %d damaged copies, %d still readable\n", good, tried, accepted);
    snprintf(n, sizeof(n), "%s/gameinfo/strings/strings.str", argv[1]);
    void *p = load(n, &size); GuStrings *t = gu_strings_parse(p, size);
    printf("New game: %s\n", gu_strings_find(t, "IDS_SHELL_NEW_GAME")); gu_strings_free(t); free(p);
    return 0;
}
