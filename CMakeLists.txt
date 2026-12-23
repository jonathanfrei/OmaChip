cmake_minimum_required(VERSION 3.21)
project(omachip LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

find_package(Qt6 6.11 REQUIRED COMPONENTS Core Gui Network Qml Quick QuickControls2 DBus Test Multimedia Concurrent)

# Everything but main.cpp, shared by the app and the tests, so each source
# compiles once and a new file in src/ needs no line here.
file(GLOB omachip_sources CONFIGURE_DEPENDS src/*.cpp src/*.h)
list(REMOVE_ITEM omachip_sources ${CMAKE_SOURCE_DIR}/src/main.cpp)
add_library(omachip_core STATIC ${omachip_sources})
find_program(BLOOD blood REQUIRED)
add_custom_command(OUTPUT ${CMAKE_BINARY_DIR}/libchip.a ${CMAKE_BINARY_DIR}/chip.h
  COMMAND ${BLOOD} build omachip --emit staticlib --emit-header ${CMAKE_BINARY_DIR}/chip.h -o ${CMAKE_BINARY_DIR}/libchip.a
  WORKING_DIRECTORY ${CMAKE_SOURCE_DIR}/engine
  DEPENDS engine/game.blood engine/package.blood)
target_sources(omachip_core PRIVATE ${CMAKE_BINARY_DIR}/chip.h)
target_include_directories(omachip_core PRIVATE ${CMAKE_BINARY_DIR})
target_link_libraries(omachip_core PUBLIC ${CMAKE_BINARY_DIR}/libchip.a)
add_test(NAME blood_rules COMMAND ${BLOOD} test WORKING_DIRECTORY ${CMAKE_SOURCE_DIR}/engine)
target_include_directories(omachip_core PUBLIC src)
target_link_libraries(omachip_core PUBLIC
  Qt6::Core Qt6::Gui Qt6::Network Qt6::Qml Qt6::Quick Qt6::QuickControls2 Qt6::DBus Qt6::Multimedia Qt6::Concurrent)
target_compile_options(omachip_core PUBLIC -Wall -Wextra)

add_executable(omachip src/main.cpp src/resources.qrc)
target_link_libraries(omachip PRIVATE omachip_core)
add_executable(web_audio EXCLUDE_FROM_ALL tools/web_audio.cpp)
target_link_libraries(web_audio PRIVATE omachip_core)

# The tests load the real Main.qml, so they carry the resources too.
enable_testing()
add_executable(omachip_tests tests/omachip_tests.cpp src/resources.qrc)
target_link_libraries(omachip_tests PRIVATE omachip_core Qt6::Test)
add_test(NAME omachip_tests COMMAND omachip_tests)
set_tests_properties(omachip_tests PROPERTIES ENVIRONMENT QT_QPA_PLATFORM=offscreen)

# `cmake --install build --prefix ~/.local` puts the app in the launcher
# before it is packaged; a package installs the same files under /usr.
include(GNUInstallDirs)
install(TARGETS omachip RUNTIME DESTINATION ${CMAKE_INSTALL_BINDIR})
install(FILES share/omachip.desktop DESTINATION ${CMAKE_INSTALL_DATADIR}/applications)
install(FILES share/omachip.svg DESTINATION ${CMAKE_INSTALL_DATADIR}/icons/hicolor/scalable/apps)
install(FILES LICENSE DESTINATION ${CMAKE_INSTALL_DATADIR}/licenses/omachip)
