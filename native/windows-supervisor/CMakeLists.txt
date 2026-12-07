cmake_minimum_required(VERSION 3.20)
project(osm_windows_supervisor LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_executable(osm-windows-supervisor main.cpp)
