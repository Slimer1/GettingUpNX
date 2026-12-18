# Standard libnx build, except that every path is relative so it works in folders with spaces.
.SUFFIXES:

ifeq ($(strip $(DEVKITPRO)),)
$(error "Please set DEVKITPRO in your environment. export DEVKITPRO=<path to>/devkitpro")
endif

APPS        :=  GettingUpTextureViewer GettingUpModelViewer GettingUpLevelViewer GettingUp GettingUpTest
APP_AUTHOR  :=  Getting Up port
APP_VERSION :=  0.1.4

ifndef GU_IN_BUILD
#---------------------------------------------------------------------------------
.PHONY: all clean
all:
	@mkdir -p build
	@$(MAKE) --no-print-directory -C build -f ../Makefile GU_IN_BUILD=1

clean:
	@echo clean ...
	@rm -fr build $(foreach a,$(APPS),$(a).nro $(a).nacp $(a).elf)

else
#---------------------------------------------------------------------------------
DEPSDIR :=  .
# The icon on the home menu: your own 256x256 icon.jpg beside this Makefile, if you have one (none is in the repository)
ICON    ?=  $(wildcard ../icon.jpg)
include $(DEVKITPRO)/libnx/switch_rules

VPATH   :=  ../source ../apps ../shaders ../menu ../../gu_file_nx/source ../../gu_sound_nx/source
SHADERS :=  gu_vsh.dksh.o gu_fsh.dksh.o mesh_vsh.dksh.o mesh_fsh.dksh.o
SHARED  :=  $(patsubst ../source/%.c,%.o,$(wildcard ../source/*.c)) gu_file.o gu_xbe.o viewer.o follow.o $(SHADERS)
MENU    :=  $(patsubst ../menu/%.c,%.o,$(wildcard ../menu/*.c)) gu_sound.o gu_adpcm.o gu_wma.o gu_audio_out.o
LD      :=  $(CC)

ARCH    :=  -march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE
CFLAGS  :=  -g -Wall -Wextra -Wno-unused-parameter -O2 -ffunction-sections $(ARCH) \
            -I../source -I../apps -I../../gu_file_nx/source -I../../gu_sound_nx/source -I. -I$(LIBNX)/include -D__SWITCH__ -DGU_VERSION=\"$(APP_VERSION)\"
LDFLAGS =   -specs=$(LIBNX)/switch.specs -g $(ARCH) -Wl,-Map,$(notdir $*.map)
LIBPATHS := -L$(LIBNX)/lib
LIBS    :=  -ldeko3dd -lnx -lm

.PHONY: all
all: $(foreach a,$(APPS),../$(a).nro)

# $(call app,program,title,its own source files)
define app
../$(1).nro ../$(1).elf ../$(1).nacp: APP_TITLE := $(2)
../$(1).nro: NROFLAGS := $(if $(ICON),--icon=$(ICON)) --nacp=../$(1).nacp
../$(1).nro: ../$(1).elf ../$(1).nacp $(ICON)
../$(1).elf: OFILES := $(addsuffix .o,$(3)) $(SHARED)
../$(1).elf: $(addsuffix .o,$(3)) $(SHARED)
endef
$(eval $(call app,GettingUpTextureViewer,Getting Up Texture Viewer,texture_viewer))
$(eval $(call app,GettingUpModelViewer,Getting Up Model Viewer,model_viewer))
$(eval $(call app,GettingUpLevelViewer,Getting Up Level Viewer,level_viewer))
$(eval $(call app,GettingUp,Getting Up,$(MENU:.o=)))

# The test build: every level, film and the "Next level" choice open from the start
MENU_T  :=  $(patsubst gu_update.o,gu_update_t.o,$(patsubst menu.o,menu_t.o,$(patsubst play.o,play_t.o,$(MENU))))
$(eval $(call app,GettingUpTest,Getting Up (test),$(MENU_T:.o=)))
%_t.o: %.c
	@echo $(notdir $<) "(test)"
	@$(CC) -MMD -MP -MF $*_t.d $(CFLAGS) -DGU_UNLOCKED -c $< -o $@

# The shaders are compiled and built into the program
gu_gpu.o: $(SHADERS)
%_vsh.dksh: %_vsh.glsl
	@echo $(notdir $<)
	@uam -s vert -o $@ $<
%_fsh.dksh: %_fsh.glsl
	@echo $(notdir $<)
	@uam -s frag -o $@ $<
%.dksh.o: %.dksh
	@$(bin2o)

-include $(SHARED:.o=.d) $(MENU:.o=.d) menu_t.d play_t.d texture_viewer.d model_viewer.d level_viewer.d
endif
