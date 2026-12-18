#include <stdlib.h>
#include <string.h>
#include "gu_screen.h"

// Strings and items are kept in blocks that are freed together.
typedef struct Block { struct Block *next; size_t used; char data[]; } Block;
#define BLOCK 0x10000
#define DEEPEST 12

typedef struct {
    const uint8_t *at, *end;
    Block         *blocks;
    const char    *problem;
    int            depth;
} Reader;

static void *take(Reader *r, size_t size)
{
    size = (size + 15) & ~(size_t)15;
    if (!r->blocks || r->blocks->used + size > BLOCK) {
        Block *b = calloc(1, sizeof(Block) + (size > BLOCK ? size : BLOCK) + 16);
        if (!b) { r->problem = "out of memory"; return NULL; }
        b->next = r->blocks;
        r->blocks = b;
    }
    void *p = (void *)(((uintptr_t)r->blocks->data + 15) & ~(uintptr_t)15);
    p = (char *)p + r->blocks->used;
    r->blocks->used += size;
    return p;
}

static void raw(Reader *r, void *to, size_t size)
{
    if ((size_t)(r->end - r->at) < size) {
        if (!r->problem) r->problem = "file ends too soon";
        memset(to, 0, size);
        return;
    }
    memcpy(to, r->at, size);
    r->at += size;
}
static uint32_t u32(Reader *r) { uint32_t v; raw(r, &v, 4); return v; }
static int      i16(Reader *r) { int16_t v; raw(r, &v, 2); return v; }
static float    f32(Reader *r) { float v; raw(r, &v, 4); return v == v && v > -1e6f && v < 1e6f ? v : 0; }
static bool     yes(Reader *r) { uint32_t v = u32(r); if (v > 1 && !r->problem) r->problem = "a yes/no that is neither"; return v == 1; }

static const char *str(Reader *r)
{
    uint32_t n = u32(r);
    if (!n) return "";
    if (n > 2000 || n > (size_t)(r->end - r->at)) { if (!r->problem) r->problem = "a text that is too long"; return ""; }
    char *s = take(r, n + 1);
    if (!s) return "";
    raw(r, s, n);
    s[n] = 0;
    return s;
}

static GuItem *read_item(Reader *r, GuItem *parent);

static bool read_children(Reader *r, GuItem *parent, GuItem ***list, int *count)
{
    uint32_t n = u32(r);
    if (r->problem) return false;
    if (n > 3000) { r->problem = "too many items"; return false; }
    if (!(*list = take(r, (n + 1) * sizeof(GuItem *)))) return false;
    for (uint32_t i = 0; i < n; i++) {
        GuItem *c = read_item(r, parent);
        if (!c) return false;
        (*list)[(*count)++] = c;
    }
    return true;
}

static void base(Reader *r, GuItem *o)
{
    o->name = str(r);
    o->x = f32(r); o->y = f32(r); o->alpha = f32(r);
    o->up = str(r); o->down = str(r); o->left = str(r); o->right = str(r); o->next = str(r);
    o->startVisible = yes(r);
    read_children(r, o, &o->child, &o->children);
}

static void text(Reader *r, GuItem *o)
{
    base(r, o);
    o->isText = true;
    o->color = i16(r); o->font = i16(r);
    o->tag = str(r);
    str(r);                         // the font's name; the number is used
    o->rotation = i16(r);
}

static void pictures(Reader *r, GuItem *o)
{
    uint32_t n = u32(r);
    if (r->problem) return;
    if (n > 200) { r->problem = "too many pictures"; return; }
    if (!(o->picture = take(r, (n + 1) * sizeof(*o->picture)))) return;
    for (uint32_t i = 0; i < n && !r->problem; i++) {
        if (strcmp(str(r), "NewTexture") && !r->problem) r->problem = "an unknown kind of picture";
        GuScreenPicture *p = &o->picture[i];
        p->width = i16(r); p->height = i16(r);
        p->file = str(r);
        p->xboxOnly = yes(r); p->ps2Only = yes(r); p->pcOnly = yes(r);
        yes(r);                     // loaded later
        if (!r->problem) o->pictures++;
    }
}

static void picture(Reader *r, GuItem *o)
{
    base(r, o);
    o->start = i16(r);
    o->flipX = yes(r); o->flipY = yes(r);
    o->rotation = i16(r);
    o->scaleY = f32(r); o->scaleX = f32(r);
    pictures(r, o);
    if (o->start < 0 || o->start >= o->pictures) o->start = 0;
}

static void screen(Reader *r, GuItem *o) { base(r, o); o->transition = f32(r); o->focus = str(r); }
static void wrap(Reader *r, GuItem *o) { int w = i16(r), h = i16(r); text(r, o); o->maxWidth = w; o->lineHeight = h; }
static void ascii(Reader *r, GuItem *o) { base(r, o); o->isText = true; o->color = i16(r); o->font = i16(r); o->symbol = str(r); str(r); o->tag = ""; }
static void colored(Reader *r, GuItem *o) { picture(r, o); o->argb = u32(r); }
static void tiled(Reader *r, GuItem *o) { picture(r, o); o->tilesX = i16(r); o->tilesY = i16(r); o->gapX = i16(r); o->gapY = i16(r); }
static void scaled(Reader *r, GuItem *o) { text(r, o); o->scaleY = f32(r); o->scaleX = f32(r); }
static void veil(Reader *r, GuItem *o) { picture(r, o); for (int i = 0; i < 4; i++) o->corner[i] = f32(r); }
static void train(Reader *r, GuItem *o) { picture(r, o); o->additive = yes(r); }
static void button(Reader *r, GuItem *o) { const char *b = str(r); picture(r, o); o->button = b; }
static void numbered(Reader *r, GuItem *o) { text(r, o); o->index = (int)u32(r); }
static void mission(Reader *r, GuItem *o) { picture(r, o); o->index = i16(r); o->symbol = str(r); o->extra = str(r); }
static void letter(Reader *r, GuItem *o) { text(r, o); o->symbol = str(r); }
static void page(Reader *r, GuItem *o) { base(r, o); o->focus = str(r); }
static void legend_button(Reader *r, GuItem *o) { picture(r, o); o->symbol = str(r); o->extra = str(r); o->index = (int)u32(r); }
static void legend(Reader *r, GuItem *o) { base(r, o); o->index = (int)u32(r); }
static void freeform(Reader *r, GuItem *o) { base(r, o); o->index = (int)u32(r); o->focus = str(r); o->oneColor = yes(r); }

// The list of pieces says 100 and has more than that, so they are counted by their name
static void designs(Reader *r, GuItem *o, const char *cls)
{
    static const char piece[] = "\x0c\0\0\0MissionPiece";
    uint32_t n = u32(r), room = 0;
    for (uint32_t i = 0; !r->problem; i++) {
        bool more = (size_t)(r->end - r->at) > sizeof(piece) && !memcmp(r->at, piece, sizeof(piece) - 1);
        if (i >= n && !more) break;
        if (i >= 1000) { r->problem = "too many designs"; return; }
        if (i == room) {
            GuScreenGraf *was = o->graf;
            if (!(o->graf = take(r, (size_t)(room + 128) * sizeof(*was)))) { o->grafs = 0; return; }
            if (room) memcpy(o->graf, was, room * sizeof(*was));
            room += 128;
        }
        if (strcmp(str(r), cls)) { if (!r->problem) r->problem = "an unknown kind of design"; return; }
        GuScreenGraf *g = &o->graf[i];
        g->file = str(r);
        g->width = i16(r); g->height = i16(r);
        g->mission = (int)u32(r);
        u32(r);                         // the boss it comes from
        u32(r);
        g->kind = (int)u32(r);
        if (*cls == 'F') { g->turn = i16(r); g->dy = i16(r); g->dx = i16(r); g->markY = i16(r); g->markX = i16(r); }
        else g->colors = (int)u32(r);
        if (!r->problem) o->grafs++;
    }
}
static void pieces(Reader *r, GuItem *o) { base(r, o); designs(r, o, "MissionPiece"); }
static void scroll_list(Reader *r, GuItem *o)
{
    base(r, o);
    designs(r, o, "FreeformGraffiti");
    o->rows = (int)u32(r); o->columns = (int)u32(r);
    o->rowStep = (int)u32(r); o->columnStep = (int)u32(r);
    o->oneColor = yes(r);
    if ((o->rows < 1 || o->rows > 20 || o->columns < 1 || o->columns > 20) && !r->problem) r->problem = "a list without rows";
}
static void legend_text(Reader *r, GuItem *o) { wrap(r, o); o->index = (int)u32(r); }
static void magazine(Reader *r, GuItem *o) { base(r, o); o->symbol = str(r); o->extra = str(r); }
static void legend_nav(Reader *r, GuItem *o) { text(r, o); o->symbol = str(r); o->extra = str(r); o->index = (int)u32(r); }
static void ipod(Reader *r, GuItem *o)
{
    wrap(r, o);
    uint32_t n = u32(r);
    if (r->problem) return;
    if (n > 500) { r->problem = "too many songs"; return; }
    if (!(o->song = take(r, (n + 1) * sizeof(*o->song)))) return;
    for (uint32_t i = 0; i < n && !r->problem; i++) {
        GuScreenSong *s = &o->song[i];
        str(r);
        s->title = str(r); s->artist = str(r); s->file = str(r);
        u32(r);
        s->bonus = u32(r) != 0;
        if (!r->problem) o->songs++;
    }
}

static const struct { void (*read)(Reader *, GuItem *); const char *classes; } k_kinds[] = {
    { base, " NewScreenItem Clock ScreenShaker StartScreenMonitor SelectMissionTrainPass VersusModeCharacterSelection VersusModeArenaSelection"
            " ConceptArtSelection MasterUnlockList HeaderInfo GameNameText debugMapList " },
    { text, " TextScreenItem MainMenuSelection MainMenuSubSelection OptionsSelection BarSelection OptionsToggle DifficultyToggle ResolutionToggle"
            " TotalReputationDisplay StatisticsDisplay SelectMissionScrollingText CapsLockButton ShiftButton SpaceBarButton DeleteButton"
            " FinishButton ClearButton LoadGameList SaveGameList MagazineStandScrollingText DebugTextItem FlipBoardScreenItem"
            " BlackBookNavigationButton FreeformNavigationButton " },
    { picture, " TextureScreenItem AdditiveBlendingTexture WalkingFigure NewWalkingFigure SprayPaintingFigure FlippingScreenItem PipBar"
               " StartScreenWalkingFigure ConceptArtScreenItem BlackBookBackground " },
    { screen, " Screen DynamicLoadingScreen MainMenuScreen ShellFlipBoardScreen StartScreen SelectMissionScreen LoadGameScreen SelectGameScreen"
              " NameGameScreen BlackBookScreen CreditsScreen LobbyScreen FlipBoard " },
    { wrap, " LineWrappedTextScreenItem PopupMessage DefaultPopup ChoicePopup ControllerPopup FormattingPopup LoadingPopup SavingPopup"
            " ReplacingPopup DeletingPopup LoadingPreviewsPopup MissionSummaryPopup " },
    { colored, " ColoredTexture MapLauncher " }, { tiled, " TiledTexture SelectMissionSubNavigation " }, { ascii, " AsciiTextScreenItem " },
    { scaled, " ScaledText LobbyNavigationButton " }, { veil, " DarkeningVeil " }, { train, " MovingTrain AnimatingTrane " },
    { button, " ButtonIcon " }, { numbered, " ControlToggle MovieUnlockButton ConceptArtUnlockButton PieceNavigationButton " },
    { mission, " SelectMissionNavigation " }, { letter, " KioskLetterButton CreditsNavigationButton " },
    { page, " BlackBookPage LivingLegendIndexPage LegendIndexPage LegendSpreadPage " }, { legend_button, " LegendIndexButton " },
    { legend, " LegendSpread " }, { pieces, " PieceScrollList " }, { scroll_list, " FreeformScrollList " }, { freeform, " FreeFormList " }, { legend_text, " LegendScrollingText " },
    { magazine, " MagazineStandNavigationButton " }, { legend_nav, " LegendNavigationButton " }, { ipod, " IPodPopup " },
};

static GuItem *read_item(Reader *r, GuItem *parent)
{
    const char *cls = str(r);
    if (r->problem) return NULL;
    char key[68];
    size_t n = strlen(cls);
    if (n && n < 64 && !strchr(cls, ' ') && r->depth < DEEPEST) {
        key[0] = ' ';
        memcpy(key + 1, cls, n);
        strcpy(key + 1 + n, " ");
        for (unsigned i = 0; i < sizeof(k_kinds) / sizeof(k_kinds[0]); i++) {
            if (!strstr(k_kinds[i].classes, key)) continue;
            GuItem *o = take(r, sizeof(*o));
            if (!o) return NULL;
            o->cls = cls;
            o->parent = parent;
            o->scaleX = o->scaleY = 1;
            o->argb = 0xffffffff;
            o->next = o->tag = o->symbol = o->extra = o->focus = o->button = "";
            r->depth++;
            k_kinds[i].read(r, o);
            r->depth--;
            return r->problem ? NULL : o;
        }
    }
    r->problem = "an unknown kind of item";
    return NULL;
}

bool gu_screen_parse(const void *file, size_t size, GuScreen *s)
{
    Reader r = { file, (const uint8_t *)file + size, NULL, NULL, 0 };
    memset(s, 0, sizeof(*s));
    u32(&r);
    s->name = str(&r);
    read_children(&r, NULL, &s->item, &s->items);
    s->memory = r.blocks;
    if (!r.problem && r.at != r.end) r.problem = "there is more in the file than was read";
    const char *problem = r.problem;
    if (problem) gu_screen_free(s);
    s->problem = problem;
    return !problem;
}

void gu_screen_free(GuScreen *s)
{
    for (Block *b = s->memory, *next; b; b = next) { next = b->next; free(b); }
    memset(s, 0, sizeof(*s));
}

static bool same_name(const char *a, const char *b)      // the files themselves are not consistent about capitals
{
    for (; *a && *b; a++, b++) if ((*a >= 'A' && *a <= 'Z' ? *a + 32 : *a) != (*b >= 'A' && *b <= 'Z' ? *b + 32 : *b)) return false;
    return *a == *b;
}

GuItem *gu_item_find(GuItem *parent, const char *name)
{
    for (int i = 0; i < parent->children; i++) {
        GuItem *c = parent->child[i];
        if (same_name(c->name, name)) return c;
        if ((c = gu_item_find(c, name))) return c;
    }
    return NULL;
}
