// The black book's own pages. See black_book.h.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "black_book.h"
#include "menu_draw.h"
#include "gu_file.h"

#define CREDIT_LINES 15         // on a page
#define CREDIT_TIME  5.0f       // and then it turns by itself
#define SLIDE        0.25f      // seconds, from one piece to the next

enum { NONE, LISTS, LEGENDS, CREDITS };
enum { AT_CARD, AT_KIND, AT_LIST };

static struct {
    int         what;
    GuItem     *root;
    GuBookHost  host;
    float       time;
    // Lists of designs. card: those chosen, list: all there are
    GuItem     *card, *list;
    int         where, slot, at;                // at: number into list->graf
    int         kind, kindAt[5], color;         // pieces. color: 0, or so many after the one at "at"
    float       slide;                          // what is left of it
    int         slideWay;
    // Legends
    GuItem     *page[64], *focus;
    int         pages, now, index;              // index: the last page of tags that he saw
    // Credits
    char       *text, **line;
    int         lines, sheet;
} b;
static char s_credits[80];

static bool is(const GuItem *o, const char *cls) { return !strcmp(o->cls, cls); }
static GuItem *find(const char *name) { return b.root ? gu_item_find(b.root, name) : NULL; }
static void show(const char *name, bool on) { GuItem *o = find(name); if (o) o->visible = on; }
static float pulse(void) { return (cosf(b.time * 8) + 1) * 0.5f; }

// ---- designs ----

static const GuScreenGraf *design(int i) { return b.list && i >= 0 && i < b.list->grafs ? &b.list->graf[i] : NULL; }
static bool open_(const GuScreenGraf *g) { return g && (!b.host.reached || g->mission <= b.host.reached()); }     // each design: the level that unlocks it
static bool pieces(void) { return b.card && b.card->index == GU_BOOK_PIECES; }
static char *picked(int slot) { return gu_book.pick[b.card->index][slot]; }

static int picture_of(const char *name)
{
    char file[80];
    if (!name || !*name) return 0;
    snprintf(file, sizeof(file), "front_end\\tag_art\\%s", name);
    int id = menu_picture(file, NULL, NULL);
    if (id) return id;
    snprintf(file, sizeof(file), "..\\textures\\tag_art\\%s", name);       // as the level has it
    return menu_picture(file, NULL, NULL);
}

static int next_piece(int from, int way)        // the next of this kind, over its other colours. -1 = none
{
    for (int i = from + way; design(i); i += way) {
        const GuScreenGraf *g = design(i);
        size_t n = strlen(g->file);
        if (g->kind == b.kind && n > 2 && !strcmp(g->file + n - 2, "_f") && open_(g)) return i;
    }
    return -1;
}

static void show_kind(int kind)
{
    b.kindAt[b.kind] = b.at;
    b.kind = kind;
    b.at = b.kindAt[kind] >= 0 ? b.kindAt[kind] : next_piece(-1, 1);
    b.color = 0;
    b.slide = 0;
}

static void choose_design(void)
{
    const GuScreenGraf *g = design(b.at + b.color);
    if (!g) return;
    if (!open_(g)) { b.host.wrong(); return; }                    // not reached yet
    for (int i = 0; i < GU_BOOK_PICKS; i++) if (i != b.slot && !strcmp(picked(i), g->file)) { b.host.say(b.host.string("IDS_SHELL_GRAFFITI_ALREADY_SELECTED")); return; }
    snprintf(picked(b.slot), sizeof(gu_book.pick[0][0]), "%s", g->file);
    b.host.choose();
    b.where = AT_CARD;
}

static void move_in_list(unsigned in)           // round and round on the same page
{
    const GuItem *l = b.list;
    int page = l->rows * l->columns, first = b.at - b.at % page, row = (b.at - first) / l->columns, column = (b.at - first) % l->columns, to = b.at;
    if (in & IN_LAST) to = b.at >= page ? first - page : b.at;
    else if (in & IN_NEXT) to = first + page < l->grafs ? first + page : b.at;
    else {
        int by = in & (IN_UP | IN_LEFT) ? -1 : 1;
        for (int i = 0; i < l->rows + l->columns; i++) {
            if (in & (IN_UP | IN_DOWN)) row = (row + by + l->rows) % l->rows; else column = (column + by + l->columns) % l->columns;
            if ((to = first + row * l->columns + column) < l->grafs) break;
        }
    }
    if (to == b.at || to >= l->grafs) return;
    if (in & (IN_LAST | IN_NEXT)) b.host.page(); else b.host.click();
    b.at = to;
}

static void move_in_pieces(unsigned in)
{
    const GuScreenGraf *g = design(b.at);
    int way = in & IN_UP ? -1 : in & IN_DOWN ? 1 : 0, to = way ? next_piece(b.at, way) : -1;
    if (to >= 0) { b.at = to; b.color = 0; b.slide = SLIDE; b.slideWay = way; b.host.click(); }
    way = in & IN_LEFT ? -1 : in & IN_RIGHT ? 1 : 0;
    if (way && g && b.color + way >= 0 && b.color + way <= g->colors && open_(design(b.at + b.color + way))) { b.color += way; b.host.click(); }
}

static bool list_input(unsigned in)
{
    if (b.where == AT_CARD) {
        int way = in & IN_UP ? GU_BOOK_PICKS - 1 : in & IN_DOWN ? 1 : 0;
        if (way) { b.slot = (b.slot + way) % GU_BOOK_PICKS; b.host.click(); }
        if (in & IN_X && *picked(b.slot)) { *picked(b.slot) = 0; b.host.choose(); }
        if (in & (IN_A | IN_START | IN_RIGHT)) { b.where = pieces() ? AT_KIND : AT_LIST; b.host.click(); }
        else if (in & IN_B) return false;
    } else if (b.where == AT_KIND) {
        int way = in & IN_UP ? 4 : in & IN_DOWN ? 1 : 0;
        if (way) { show_kind((b.kind + way) % 5); b.host.click(); }
        if (in & (IN_A | IN_START | IN_RIGHT) && open_(design(b.at))) { b.where = AT_LIST; b.host.click(); }
        else if (in & (IN_A | IN_START | IN_RIGHT)) b.host.wrong();       // none of this kind yet
        else if (in & (IN_B | IN_LEFT)) { b.where = AT_CARD; b.host.click(); }
    } else {
        if (in & (IN_A | IN_START)) choose_design();
        else if (in & IN_B) { b.where = pieces() ? AT_KIND : AT_CARD; b.host.click(); }
        else if (pieces()) move_in_pieces(in);
        else if (in & (IN_UP | IN_DOWN | IN_LEFT | IN_RIGHT | IN_LAST | IN_NEXT)) move_in_list(in);
    }
    return true;
}

static void list_update(void)
{
    static const char *const ICON[5] = { "MuralIcon", "RollupsIcon", "ThrowupIcon", "WheatPasteIcon", "WildStyleIcon" };
    static const char *const PEN[4] = { "IDS_SHELL_CHISEL_MARKER", "IDS_SHELL_GLASS_ETCHING_PEN", "IDS_SHELL_MARKER_PEN", "IDS_SHELL_SHOEPOLISH_MOP" };
    for (int i = 0; i < GU_BOOK_PICKS; i++) picture_of(picked(i));
    const GuScreenGraf *g = design(b.at);
    GuItem *o = find("SelectIcon");
    if (o) { o->oy = 53.0f * b.slot; o->fade = b.where == AT_CARD ? pulse() : 1; }
    if (pieces()) {
        for (int i = 0; i < 5; i++) if ((o = find(ICON[i]))) o->fade = b.kind != i || b.where == AT_CARD ? 0.45f : b.where == AT_KIND ? 0.55f + pulse() * 0.45f : 1;
        int near_[3] = { b.at + b.color, next_piece(b.at, -1), next_piece(b.at, 1) };
        for (int i = 0; i < 3; i++) if (design(near_[i])) picture_of(design(near_[i])->file);
        if (design(b.at + b.color + 1)) picture_of(design(b.at + b.color + 1)->file);
        bool there = b.where == AT_LIST && g;
        show("UpArrow", there && near_[1] >= 0); show("DownArrow", there && near_[2] >= 0);
        show("LeftArrow", there && b.color > 0); show("RightArrow", there && b.color < g->colors);
        static const char *const ARROW[4] = { "UpArrow", "DownArrow", "LeftArrow", "RightArrow" };
        for (int i = 0; i < 4; i++) if ((o = find(ARROW[i]))) o->fade = pulse();
        show("DPad", there); show("DPadLeftRight", false); show("DPadUpDown", !there);
        return;
    }
    const GuItem *l = b.list;
    int page = l->rows * l->columns, first = b.at - b.at % page;
    for (int i = first; i < first + page && design(i); i++) picture_of(design(i)->file);
    bool there = b.where == AT_LIST, last = there && first > 0, next = there && first + page < l->grafs;
    show("LeftArrow", last); show("LeftTrigger", last); show("PageLeft", last);
    show("RightArrow", next); show("RightTrigger", next); show("PageRight", next);
    show("DPad", there); show("DPadLeftRight", false); show("DPadUpDown", !there);
    if ((o = find("XImage"))) {             // at the corner of the one he points at
        o->visible = there && g;
        if (g && o->pictures) {
            o->ox = l->x + (b.at - first) % l->columns * l->columnStep + g->dx - o->picture[0].width / 2.0f + 10;
            o->oy = l->y + (b.at - first) / l->columns * l->rowStep + g->dy - o->picture[0].height / 2.0f + 10;
            o->fade = pulse();
        }
    }
    if ((o = find("MarkerText"))) {         // what pen that one is done with
        o->visible = there && g;
        if (g) o->text = b.host.string(PEN[g->kind & 3]);
        for (int i = 0; i < o->children; i++) {
            GuItem *c = o->child[i];
            c->visible = o->visible;
            if (c->pictures && c->picture[0].width) c->scaleX = (menu_text_width(o->font, o->text ? o->text : "") + 24) / c->picture[0].width;
        }
    }
}

static void draw_card(const GuItem *o, float x, float y)
{
    for (int i = 0; i < GU_BOOK_PICKS; i++, y += 53) {
        const char *name = picked(i);
        bool here = i == b.slot && b.where == AT_CARD;
        if (!*name) { menu_draw_text(10, x + 5, y + 17, "Newest", here ? 0xff8c00ff : 0x000000a0, 1, 1, 0); continue; }
        menu_draw_picture(picture_of(name), x, y, 72, 50, 0, 0, !o->oneColor ? ~0u : here ? 0xff8c00ff : 0x000000ff, false);
    }
}

static void draw_list(const GuItem *l, float x, float y)
{
    int page = l->rows * l->columns, first = b.at - b.at % page;
    for (int i = first; i < first + page && design(i); i++) {
        const GuScreenGraf *g = design(i);
        bool here = i == b.at && b.where == AT_LIST;
        menu_draw_picture(picture_of(g->file), x + (i - first) % l->columns * l->columnStep + g->dx, y + (i - first) / l->columns * l->rowStep + g->dy,
                          (float)g->width, (float)g->height, (float)g->turn, 0, !open_(g) ? (here ? 0x00000040 : 0x00000018)
                          : l->oneColor ? here ? 0xff8c00ff : 0x000000ff : here ? 0xffffffff : 0xffffff80, false);     // locked: a faint shadow
    }
}

static void draw_piece(const GuScreenGraf *g, float x, float y, float down, float size, float alpha)
{
    float w = g->width * size, h = g->height * size;
    if (b.where != AT_LIST) alpha *= b.where == AT_KIND ? 0.6f : 0.25f;
    menu_draw_picture(picture_of(g->file), x + 128 - w / 2, y + 64 - h / 2 + down, w, h, 0, 0, 0xffffff00 | (uint32_t)(alpha * 255), false);
}

static void draw_pieces(float x, float y)
{
    const GuScreenGraf *now = design(b.at + b.color), *last = design(next_piece(b.at, -1)), *next = design(next_piece(b.at, 1));
    float t = b.slide / SLIDE, move = b.slideWay * t * 100;       // everything comes from where it was
    if (last) draw_piece(last, x, y, -100 + (b.slideWay > 0 ? move : 0), 0.5f + (b.slideWay > 0 ? 0.25f * t : 0), b.slideWay > 0 ? 0.5f + 0.5f * t : 0.5f * (1 - t));
    if (next) draw_piece(next, x, y, 100 + (b.slideWay < 0 ? move : 0), 0.5f + (b.slideWay < 0 ? 0.25f * t : 0), b.slideWay < 0 ? 0.5f + 0.5f * t : 0.5f * (1 - t));
    if (now) draw_piece(now, x, y, move, 0.75f - 0.25f * t, 1 - 0.5f * t);
}

// ---- legends ----

static bool same(const char *p, const char *q)      // some are written TkidPage and TKidPage
{
    for (; *p && *q; p++, q++) if ((*p | 32) != (*q | 32)) return false;
    return *p == *q;
}

static void go_to_page(int to, const char *focus)
{
    GuItem *p = b.page[to];
    b.now = to;
    b.focus = NULL;
    for (int i = 0; i < p->children; i++) if (same(p->child[i]->name, focus)) b.focus = p->child[i];
    if (!b.focus && p->children) b.focus = p->child[0];
}

static bool is_index(int page) { return !is(b.page[page], "LegendSpreadPage"); }

// A legend's page opens once he has met the legend in a level, or, for the living legends, found the secret of that name.
// Cope is open from the start: no level has anything of his. Obey's secret is called after Shepard Fairey
static bool legend_open(const GuItem *o)
{
    if (!b.host.found || !(is(o, "LegendIndexButton") || (is(o, "LegendNavigationButton") && is(b.page[b.now], "LivingLegendIndexPage")))) return true;
    if (same(o->name, "Cope")) return true;
    return b.host.found("Legend_", o->name) || b.host.found("BanksyRat_", o->name) || (same(o->name, "Obey") && b.host.found("BanksyRat_", "Shepard"));
}

static void back_to_index(void)                     // to the tag that leads to this page
{
    const GuItem *from = b.focus;
    const char *name = b.page[b.now]->name;
    int to = b.index;
    const GuItem *tag = NULL;
    for (int i = 0; i < b.pages; i++) {
        for (int k = 0; is_index(i) && k < b.page[i]->children; k++) {
            const GuItem *o = b.page[i]->child[k];
            if (same(o->symbol, name) && (!tag || (from && same(o->extra, from->name)))) { tag = o; to = i; }
        }
    }
    go_to_page(to, tag ? tag->name : "");
}

static int bio_lines(const GuItem *o, uint32_t color, float x, float y)
{
    return menu_draw_part(o->font, x, y, b.host.string(o->tag), color, (float)o->maxWidth, (float)o->lineHeight, -(float)o->rotation, o->frame, o->index > 0 ? o->index : 10);
}

static bool legends_input(unsigned in)
{
    GuItem *o = b.focus;
    int to = b.now + (in & IN_NEXT ? 1 : in & IN_LAST ? -1 : 0);
    if (to != b.now) {
        if (to < 0 || to >= b.pages) return true;
        go_to_page(to, b.page[to]->focus);
        b.host.page();
        return true;
    }
    if (in & IN_B) {
        if (is_index(b.now)) return false;
        back_to_index();
        b.host.page();
        return true;
    }
    if (!o) return true;
    if (is_index(b.now)) {
        const char *way = in & IN_UP ? o->up : in & IN_DOWN ? o->down : in & IN_LEFT ? o->left : in & IN_RIGHT ? o->right : "";
        for (int i = 0; *way && i < b.page[b.now]->children; i++) if (same(b.page[b.now]->child[i]->name, way)) { b.focus = b.page[b.now]->child[i]; b.host.click(); break; }
        if (!(in & (IN_A | IN_START))) return true;
        if (!legend_open(o)) { b.host.wrong(); return true; }     // not met yet
        for (int i = 0; i < b.pages; i++) if (same(b.page[i]->name, o->symbol)) { go_to_page(i, *o->extra ? o->extra : b.page[i]->focus); b.host.page(); break; }
        return true;
    }
    const char *way = in & IN_LEFT ? o->left : in & IN_RIGHT ? o->right : "";
    for (int i = 0; *way && i < b.page[b.now]->children; i++) if (same(b.page[b.now]->child[i]->name, way)) { b.focus = b.page[b.now]->child[i]; b.host.click(); break; }
    GuItem *bio = gu_item_find(o, "Description");
    if (bio && in & (IN_UP | IN_DOWN)) {
        int was = bio->frame, most = bio_lines(bio, 0, 0, 0) - (bio->index > 0 ? bio->index : 10);
        bio->frame += in & IN_UP ? -1 : 1;
        if (bio->frame > most) bio->frame = most;
        if (bio->frame < 0) bio->frame = 0;
        if (bio->frame != was) b.host.click();
    }
    return true;
}

static void legends_update(void)
{
    if (is_index(b.now)) b.index = b.now;
    for (int i = 0; i < b.pages; i++) b.page[i]->visible = i == b.now;
    GuItem *p = b.page[b.now];
    for (int i = 0; i < p->children; i++) {
        GuItem *o = p->child[i];
        bool lit = o == b.focus && (is_index(b.now) || p->children > 1);
        for (int k = 0; k < o->children; k++) {
            GuItem *c = o->child[k];
            if (strcmp(c->name, "XImage") && strcmp(c->name, "SelectOn")) continue;
            c->visible = lit;
            c->fade = pulse();
        }
        if (!is_index(b.now)) o->fade = 1;
    }
    bool index = is_index(b.now);
    GuItem *bio = b.focus ? gu_item_find(b.focus, "Description") : NULL;
    bool scrolls = !index && bio && bio_lines(bio, 0, 0, 0) > bio->index;
    show("SelectButton", index); show("SelectText", index);
    show("DPad", index); show("DPadLeftRight", !index && !scrolls && p->children > 1); show("DPadUpDown", scrolls);
    show("ScrollText", index || scrolls || p->children > 1);
    show("LeftTrigger", b.now > 0); show("PageLeft", b.now > 0);
    show("RightTrigger", b.now + 1 < b.pages); show("PageRight", b.now + 1 < b.pages);
    show("Legends", index);                 // the book's label would lie on the pictures
    GuItem *title = find("Legends");
    for (int i = 0; title && i < title->children; i++) title->child[i]->visible = index;
}

// ---- credits ----

static void credits_load(void)
{
    char path[100];
    size_t size;
    snprintf(path, sizeof(path), "%s.txt", s_credits);
    const char *file = menu_file(path, &size);
    void *loose = NULL;
    if (!file && gu_file_load(path, &loose, &size, 0)) file = loose;
    if (!file) return;
    b.text = malloc(size + 1);
    b.line = malloc((size + 1) * sizeof(char *));
    if (b.text && b.line) {
        memcpy(b.text, file, size);
        b.text[size] = 0;
        for (char *p = b.text; p; ) {
            char *end = strchr(p, '\n'), *next = end ? end + 1 : NULL;
            if (!end) end = p + strlen(p);
            while (end > p && (end[-1] == '\r' || end[-1] == ' ' || end[-1] == '\t')) end--;
            *end = 0;
            if (*p != '#' && (*p || b.lines)) b.line[b.lines++] = strcmp(p, "[SPACE]") ? p : end;
            p = next;
        }
        while (b.lines && !*b.line[b.lines - 1]) b.lines--;
    }
    free(loose);
}

static bool turn_sheet(int way)
{
    int to = b.sheet + 2 * way;
    if (to < 0) return true;
    if (to * CREDIT_LINES >= b.lines) return false;
    b.sheet = to;
    b.time = 0;
    b.host.page();
    return true;
}

static void draw_credits(void)
{
    for (int side = 0; side < 2; side++) {
        for (int i = 0; i < CREDIT_LINES; i++) {
            int n = (b.sheet + side) * CREDIT_LINES + i;
            if (n >= b.lines) return;
            const char *t = b.line[n];
            int level = t[0] == '|' ? t[1] == '|' ? 2 : 1 : 0;
            t += level;
            menu_draw_text(level == 2 ? 9 : level ? 14 : 10, (side ? 336.0f : 74.0f) + (level ? 0 : 12), 46 + i * 21.0f, t, level == 2 ? 0x000000ff : 0x202020ff, 1, 1, 0);
        }
    }
}

// ---- for menu.c ----

void book_credits(const char *file) { snprintf(s_credits, sizeof(s_credits), "%s", file); }

void book_close(void)
{
    free(b.text);
    free(b.line);
    memset(&b, 0, sizeof(b));
}

bool book_open(const char *screen, GuItem *root, const GuBookHost *host)
{
    book_close();
    b.root = root;
    b.host = *host;
    GuItem *all = find("BlackBookLocation");
    if (!strcmp(screen, "blackbook_credits")) { b.what = CREDITS; credits_load(); }
    else if (!strcmp(screen, "blackbook_legends")) {
        for (int i = 0; all && i < all->children && b.pages < 64; i++) if (strstr(all->child[i]->cls, "Page")) b.page[b.pages++] = all->child[i];
        if (b.pages) { b.what = LEGENDS; go_to_page(0, ""); }
    } else {
        b.card = find("FreeFormList");
        b.list = find("ScrollList");
        if (b.card && b.list && b.card->index >= 0 && b.card->index < GU_BOOK_LISTS && b.list->grafs) {
            b.what = LISTS;
            for (int i = 0; i < 5; i++) b.kindAt[i] = -1;
            if (pieces()) show_kind(0);
            for (int k = 0; k < GU_BOOK_PICKS; k++)                  // a design chosen in a game that had it, locked in this one
                for (int i = 0; i < b.list->grafs; i++) if (!strcmp(picked(k), b.list->graf[i].file) && !open_(&b.list->graf[i])) *picked(k) = 0;
        }
    }
    if (!b.what) { book_close(); return false; }
    book_update(0);
    return true;
}

bool book_input(unsigned in)
{
    if (b.what == LISTS) return list_input(in);
    if (b.what == LEGENDS) return legends_input(in);
    if (in & IN_B) return false;
    if (in & (IN_LAST | IN_LEFT)) turn_sheet(-1);
    else if (in & (IN_NEXT | IN_RIGHT | IN_A)) return turn_sheet(1);
    return true;
}

bool book_update(float seconds)
{
    b.time += seconds;
    if ((b.slide -= seconds) < 0) b.slide = 0;
    if (b.what == LISTS) list_update();
    if (b.what == LEGENDS) legends_update();
    if (b.what != CREDITS) return true;
    show("LeftTrigger", b.sheet > 0); show("PageLeft", b.sheet > 0);
    return b.time < CREDIT_TIME || turn_sheet(1);
}

bool book_draws(const GuItem *o, float x, float y)
{
    if (!b.what) return false;
    if (b.what == LEGENDS) {
        if (strstr(o->cls, "Page")) return !o->visible;
        if (!legend_open(o)) return true;                    // not met yet: not in the book
        if (is(o, "LegendScrollingText")) { bio_lines(o, menu_color(o->color, 1), x, y); return true; }
        return false;
    }
    if (o == b.card) draw_card(o, x, y);
    else if (o != b.list) return false;
    else if (pieces()) draw_pieces(x, y);
    else draw_list(o, x, y);
    return true;
}

void book_draw_over(void)
{
    if (b.what == CREDITS) draw_credits();
    if (b.what == LISTS && b.where == AT_CARD && *picked(b.slot)) {
        menu_draw_picture(menu_picture("front_end\\controls\\s_c_xbox_xbutton01", NULL, NULL), 155, 415, 32, 32, 0, 0, ~0u, false);
        menu_draw_text(5, 187, 421, "Newest", menu_color(5, 1), 1, 1, 0);
    }
}
