cmake_minimum_required(VERSION 3.16)
project(DisasterRescueCommanderEngine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(drc_core STATIC
    src/CityGraph.cpp
    src/VehicleFleet.cpp
    src/LevelCampaign.cpp
)
target_include_directories(drc_core PUBLIC include)

add_executable(drc_engine src/main.cpp)
target_link_libraries(drc_engine PRIVATE drc_core)

enable_testing()
add_executable(drc_tests tests/engine_tests.cpp)
target_link_libraries(drc_tests PRIVATE drc_core)
add_test(NAME EngineSuite COMMAND drc_tests)
