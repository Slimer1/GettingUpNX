// Runs a viewer on a PC: <program> <game folder> <script> <output prefix>. See soft_gpu.c.
// Built with APP set to the viewer's source file.
#define main app_main
#define gu_file_init(x) gu_file_init(g_root)
static const char *g_root;
#include "../apps/viewer.c"
#include APP
#undef main
void host_script(const char *script, const char *prefix);
int main(int argc, char **argv)
{
    if (argc < 4) return 2;
    g_root = argv[1];
    host_script(argv[2], argv[3]);
    return app_main(0, NULL);
}
