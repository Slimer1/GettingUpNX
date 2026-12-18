# Standard libnx build, except that every path is relative so it works in folders with spaces.
.SUFFIXES:

ifeq ($(strip $(DEVKITPRO)),)
$(error "Please set DEVKITPRO in your environment. export DEVKITPRO=<path to>/devkitpro")
endif

TARGET      :=  GettingUpSoundTest
APP_TITLE   :=  Getting Up Sound Test
APP_AUTHOR  :=  Getting Up port
APP_VERSION :=  0.1.0

ifndef GU_IN_BUILD
#---------------------------------------------------------------------------------
.PHONY: all clean
all:
	@mkdir -p build
	@$(MAKE) --no-print-directory -C build -f ../Makefile GU_IN_BUILD=1

clean:
	@echo clean ...
	@rm -fr build $(TARGET).nro $(TARGET).nacp $(TARGET).elf

else
#---------------------------------------------------------------------------------
OUTPUT  :=  ../$(TARGET)
DEPSDIR :=  .
include $(DEVKITPRO)/libnx/switch_rules

VPATH   :=  ../source ../../gu_file_nx/source
OFILES  :=  $(patsubst ../source/%.c,%.o,$(wildcard ../source/*.c)) gu_file.o
LD      :=  $(CC)

ARCH    :=  -march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE
CFLAGS  :=  -g -Wall -Wextra -Wno-unused-parameter -O2 -ffunction-sections $(ARCH) \
            -I../source -I../../gu_file_nx/source -I$(LIBNX)/include -D__SWITCH__
LDFLAGS =   -specs=$(LIBNX)/switch.specs -g $(ARCH) -Wl,-Map,$(notdir $*.map)
LIBPATHS := -L$(LIBNX)/lib
LIBS    :=  -lnx -lm
NROFLAGS := --icon=$(LIBNX)/default_icon.jpg --nacp=$(OUTPUT).nacp

.PHONY: all
all: $(OUTPUT).nro
$(OUTPUT).nro: $(OUTPUT).elf $(OUTPUT).nacp
$(OUTPUT).elf: $(OFILES)

-include $(OFILES:.o=.d)
endif
