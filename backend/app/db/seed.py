import os
import sys
import random
import math
from datetime import datetime, timedelta, timezone
import pandas as pd
import numpy as np
from sqlalchemy.orm import Session
from app.db.database import SessionLocal, Base, engine
from app.models.models import (
    City, Station, AirQualityObservation, AlertRecord,
    User, UserFavoriteCity, SystemActivityLog
)
from app.services.aqi_calculator import calculate_cpcb_aqi, get_aqi_category
from app.core.config import settings
from app.core.security import hash_password

# 15 Major Indian Urban Centers and Real Monitoring Stations
INDIAN_CITIES = [
    {
        "name": "Delhi",
        "state": "Delhi",
        "country": "India",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "stations": [
            {"name": "Anand Vihar, Delhi", "code": "DEL-AV-01", "lat": 28.6476, "lng": 77.3158, "elevation": 215.0, "base_pm25": 115},
            {"name": "RK Puram, Delhi", "code": "DEL-RKP-02", "lat": 28.5647, "lng": 77.1743, "elevation": 220.0, "base_pm25": 85},
            {"name": "Punjabi Bagh, Delhi", "code": "DEL-PB-03", "lat": 28.6725, "lng": 77.1306, "elevation": 218.0, "base_pm25": 95},
            {"name": "ITO, Central Delhi", "code": "DEL-ITO-04", "lat": 28.6312, "lng": 77.2410, "elevation": 216.0, "base_pm25": 105},
        ]
    },
    {
        "name": "Lucknow",
        "state": "Uttar Pradesh",
        "country": "India",
        "latitude": 26.8467,
        "longitude": 80.9462,
        "stations": [
            {"name": "Hazratganj, Lucknow", "code": "LKO-HG-01", "lat": 26.8467, "lng": 80.9462, "elevation": 123.0, "base_pm25": 80},
            {"name": "Talkatora Industrial, Lucknow", "code": "LKO-TI-02", "lat": 26.8306, "lng": 80.8986, "elevation": 120.0, "base_pm25": 110},
            {"name": "Gomti Nagar, Lucknow", "code": "LKO-GN-03", "lat": 26.8530, "lng": 80.9984, "elevation": 125.0, "base_pm25": 70},
        ]
    },
    {
        "name": "Prayagraj",
        "state": "Uttar Pradesh",
        "country": "India",
        "latitude": 25.4358,
        "longitude": 81.8463,
        "stations": [
            {"name": "Civil Lines, Prayagraj", "code": "PRY-CL-01", "lat": 25.4529, "lng": 81.8349, "elevation": 98.0, "base_pm25": 78},
            {"name": "Jhunsi, Prayagraj", "code": "PRY-JH-02", "lat": 25.4338, "lng": 81.9056, "elevation": 95.0, "base_pm25": 65},
            {"name": "Phaphamau, Prayagraj", "code": "PRY-PH-03", "lat": 25.5204, "lng": 81.8596, "elevation": 96.0, "base_pm25": 60},
        ]
    },
    {
        "name": "Kanpur",
        "state": "Uttar Pradesh",
        "country": "India",
        "latitude": 26.4499,
        "longitude": 80.3319,
        "stations": [
            {"name": "Nehru Nagar, Kanpur", "code": "KNP-NN-01", "lat": 26.4716, "lng": 80.3236, "elevation": 126.0, "base_pm25": 92},
            {"name": "Kalyanpur, Kanpur", "code": "KNP-KP-02", "lat": 26.4947, "lng": 80.2580, "elevation": 128.0, "base_pm25": 75},
        ]
    },
    {
        "name": "Varanasi",
        "state": "Uttar Pradesh",
        "country": "India",
        "latitude": 25.3176,
        "longitude": 82.9739,
        "stations": [
            {"name": "Bhelupur, Varanasi", "code": "VNS-BP-01", "lat": 25.2952, "lng": 82.9912, "elevation": 82.0, "base_pm25": 76},
            {"name": "BHU Campus, Varanasi", "code": "VNS-BHU-02", "lat": 25.2677, "lng": 82.9913, "elevation": 85.0, "base_pm25": 58},
            {"name": "Ardali Bazar, Varanasi", "code": "VNS-AB-03", "lat": 25.3374, "lng": 82.9806, "elevation": 80.0, "base_pm25": 84},
        ]
    },
    {
        "name": "Mumbai",
        "state": "Maharashtra",
        "country": "India",
        "latitude": 19.0760,
        "longitude": 72.8777,
        "stations": [
            {"name": "Bandra Kurla Complex (BKC)", "code": "MUM-BKC-01", "lat": 19.0657, "lng": 72.8687, "elevation": 14.0, "base_pm25": 75},
            {"name": "Colaba Coastal Zone", "code": "MUM-COL-02", "lat": 18.9067, "lng": 72.8147, "elevation": 11.0, "base_pm25": 48},
            {"name": "Andheri East Metro Hub", "code": "MUM-AND-03", "lat": 19.1136, "lng": 72.8697, "elevation": 20.0, "base_pm25": 82},
            {"name": "Navi Mumbai Vashi", "code": "MUM-NAV-04", "lat": 19.0330, "lng": 73.0297, "elevation": 15.0, "base_pm25": 68},
        ]
    },
    {
        "name": "Bengaluru",
        "state": "Karnataka",
        "country": "India",
        "latitude": 12.9716,
        "longitude": 77.5946,
        "stations": [
            {"name": "BTM Layout, Bengaluru", "code": "BLR-BTM-01", "lat": 12.9165, "lng": 77.6101, "elevation": 910.0, "base_pm25": 44},
            {"name": "Silk Board Junction", "code": "BLR-SLK-02", "lat": 12.9172, "lng": 77.6229, "elevation": 912.0, "base_pm25": 68},
            {"name": "Whitefield IT Corridor", "code": "BLR-WHT-03", "lat": 12.9698, "lng": 77.7500, "elevation": 905.0, "base_pm25": 46},
            {"name": "Peenya Industrial Area", "code": "BLR-PNY-04", "lat": 13.0329, "lng": 77.5141, "elevation": 920.0, "base_pm25": 76},
        ]
    },
    {
        "name": "Kolkata",
        "state": "West Bengal",
        "country": "India",
        "latitude": 22.5726,
        "longitude": 88.3639,
        "stations": [
            {"name": "Victoria Memorial Green Zone", "code": "KOL-VIC-01", "lat": 22.5448, "lng": 88.3426, "elevation": 10.0, "base_pm25": 78},
            {"name": "Rabindra Bharati University", "code": "KOL-RBU-02", "lat": 22.5850, "lng": 88.3712, "elevation": 9.0, "base_pm25": 102},
            {"name": "Salt Lake Sector V Tech Hub", "code": "KOL-SLK-03", "lat": 22.5705, "lng": 88.4312, "elevation": 11.0, "base_pm25": 66},
        ]
    },
    {
        "name": "Hyderabad",
        "state": "Telangana",
        "country": "India",
        "latitude": 17.3850,
        "longitude": 78.4867,
        "stations": [
            {"name": "Sanathnagar Industrial Hub", "code": "HYD-SNT-01", "lat": 17.4563, "lng": 78.4439, "elevation": 542.0, "base_pm25": 72},
            {"name": "HITEC City Cyber Towers", "code": "HYD-HTC-02", "lat": 17.4504, "lng": 78.3808, "elevation": 570.0, "base_pm25": 52},
            {"name": "Charminar Old City", "code": "HYD-CHM-03", "lat": 17.3616, "lng": 78.4747, "elevation": 510.0, "base_pm25": 76},
        ]
    },
    {
        "name": "Ahmedabad",
        "state": "Gujarat",
        "country": "India",
        "latitude": 23.0225,
        "longitude": 72.5714,
        "stations": [
            {"name": "Maninagar, Ahmedabad", "code": "AMD-MAN-01", "lat": 22.9978, "lng": 72.6033, "elevation": 53.0, "base_pm25": 84},
            {"name": "Chandkheda SG Highway", "code": "AMD-CHK-02", "lat": 23.1118, "lng": 72.5850, "elevation": 55.0, "base_pm25": 72},
            {"name": "Vatva GIDC Industrial Area", "code": "AMD-VAT-03", "lat": 22.9572, "lng": 72.6393, "elevation": 52.0, "base_pm25": 112},
        ]
    },
    {
        "name": "Jaipur",
        "state": "Rajasthan",
        "country": "India",
        "latitude": 26.9124,
        "longitude": 75.7873,
        "stations": [
            {"name": "Mansarovar, Jaipur", "code": "JPR-MAN-01", "lat": 26.8530, "lng": 75.7674, "elevation": 431.0, "base_pm25": 80},
            {"name": "Shastri Nagar Central", "code": "JPR-SHS-02", "lat": 26.9452, "lng": 75.7973, "elevation": 435.0, "base_pm25": 88},
            {"name": "Sitapura Industrial Zone", "code": "JPR-STP-03", "lat": 26.7725, "lng": 75.8358, "elevation": 425.0, "base_pm25": 98},
        ]
    },
    {
        "name": "Patna",
        "state": "Bihar",
        "country": "India",
        "latitude": 25.5941,
        "longitude": 85.1376,
        "stations": [
            {"name": "Samanpura, Patna", "code": "PAT-SAM-01", "lat": 25.6186, "lng": 85.0934, "elevation": 53.0, "base_pm25": 115},
            {"name": "Danapur Transit Area", "code": "PAT-DAN-02", "lat": 25.6338, "lng": 85.0441, "elevation": 54.0, "base_pm25": 102},
            {"name": "Shikarpur Central Hub", "code": "PAT-SHK-03", "lat": 25.5941, "lng": 85.1376, "elevation": 52.0, "base_pm25": 108},
        ]
    },
    {
        "name": "Agra",
        "state": "Uttar Pradesh",
        "country": "India",
        "latitude": 27.1767,
        "longitude": 78.0081,
        "stations": [
            {"name": "Taj East Gate Heritage Zone", "code": "AGR-TEG-01", "lat": 27.1724, "lng": 78.0469, "elevation": 169.0, "base_pm25": 78},
            {"name": "Sanjay Place Commercial Hub", "code": "AGR-SJP-02", "lat": 27.2023, "lng": 78.0068, "elevation": 172.0, "base_pm25": 94},
        ]
    },
    {
        "name": "Pune",
        "state": "Maharashtra",
        "country": "India",
        "latitude": 18.5204,
        "longitude": 73.8567,
        "stations": [
            {"name": "Shivajinagar, Pune", "code": "PUN-SHV-01", "lat": 18.5314, "lng": 73.8446, "elevation": 560.0, "base_pm25": 60},
            {"name": "Hinjawadi IT Park Zone 1", "code": "PUN-HNW-02", "lat": 18.5913, "lng": 73.7389, "elevation": 575.0, "base_pm25": 50},
        ]
    },
    {
        "name": "Chandigarh",
        "state": "Chandigarh",
        "country": "India",
        "latitude": 30.7333,
        "longitude": 76.7794,
        "stations": [
            {"name": "Sector 22 Commercial", "code": "CHD-S22-01", "lat": 30.7352, "lng": 76.7719, "elevation": 321.0, "base_pm25": 56},
            {"name": "Sector 53 Nature Park", "code": "CHD-S53-02", "lat": 30.7183, "lng": 76.7369, "elevation": 318.0, "base_pm25": 40},
        ]
    },
    {
        "name": "Chennai",
        "state": "Tamil Nadu",
        "country": "India",
        "latitude": 13.0827,
        "longitude": 80.2707,
        "stations": [
            {"name": "Alandur Urban Bus Terminus", "code": "CHN-ALN-01", "lat": 13.0037, "lng": 80.2014, "elevation": 12.0, "base_pm25": 54},
            {"name": "Manali Petrochem Industrial", "code": "CHN-MNL-02", "lat": 13.1667, "lng": 80.2600, "elevation": 8.0, "base_pm25": 82},
            {"name": "Velachery Residential Hub", "code": "CHN-VEL-03", "lat": 12.9815, "lng": 80.2180, "elevation": 10.0, "base_pm25": 48},
        ]
    },
    {
        "name": "Bhopal",
        "state": "Madhya Pradesh",
        "country": "India",
        "latitude": 23.2599,
        "longitude": 77.4126,
        "stations": [
            {"name": "TT Nagar Central, Bhopal", "code": "BHP-TTN-01", "lat": 23.2355, "lng": 77.4026, "elevation": 505.0, "base_pm25": 66},
            {"name": "Paryavaran Parisar, Bhopal", "code": "BHP-PAR-02", "lat": 23.2180, "lng": 77.4320, "elevation": 510.0, "base_pm25": 52},
        ]
    },
    {
        "name": "Indore",
        "state": "Madhya Pradesh",
        "country": "India",
        "latitude": 22.7196,
        "longitude": 75.8577,
        "stations": [
            {"name": "Vijay Nagar Commerce Hub", "code": "IND-VJN-01", "lat": 22.7533, "lng": 75.8937, "elevation": 553.0, "base_pm25": 72},
            {"name": "Sanwer Road Industrial GIDC", "code": "IND-SWR-02", "lat": 22.7850, "lng": 75.8450, "elevation": 545.0, "base_pm25": 94},
        ]
    },
    {
        "name": "Dehradun",
        "state": "Uttarakhand",
        "country": "India",
        "latitude": 30.3165,
        "longitude": 78.0322,
        "stations": [
            {"name": "Clock Tower Paltan Bazaar", "code": "DDN-CLK-01", "lat": 30.3256, "lng": 78.0413, "elevation": 640.0, "base_pm25": 58},
            {"name": "Rishikesh Bypass Corridor", "code": "DDN-RSK-02", "lat": 30.2980, "lng": 78.0750, "elevation": 630.0, "base_pm25": 46},
        ]
    },
    {
        "name": "Guwahati",
        "state": "Assam",
        "country": "India",
        "latitude": 26.1445,
        "longitude": 91.7362,
        "stations": [
            {"name": "Pan Bazaar Brahmaputra Hub", "code": "GAU-PAN-01", "lat": 26.1878, "lng": 91.7450, "elevation": 55.0, "base_pm25": 68},
            {"name": "IIT Guwahati Eco North", "code": "GAU-IIT-02", "lat": 26.1920, "lng": 91.6980, "elevation": 60.0, "base_pm25": 42},
        ]
    },
    {
        "name": "Srinagar",
        "state": "Jammu and Kashmir",
        "country": "India",
        "latitude": 34.0837,
        "longitude": 74.7973,
        "stations": [
            {"name": "Dal Lake Boulevard Zone", "code": "SXR-DAL-01", "lat": 34.0880, "lng": 74.8320, "elevation": 1585.0, "base_pm25": 38},
            {"name": "Lal Chowk City Center", "code": "SXR-LAL-02", "lat": 34.0720, "lng": 74.8100, "elevation": 1580.0, "base_pm25": 64},
        ]
    },
    {
        "name": "Visakhapatnam",
        "state": "Andhra Pradesh",
        "country": "India",
        "latitude": 17.6868,
        "longitude": 83.2185,
        "stations": [
            {"name": "Gajuwaka Industrial Belt", "code": "VTZ-GJW-01", "lat": 17.6920, "lng": 83.1850, "elevation": 22.0, "base_pm25": 76},
            {"name": "RK Beach Promenade", "code": "VTZ-RKB-02", "lat": 17.7120, "lng": 83.3220, "elevation": 10.0, "base_pm25": 42},
        ]
    },
    {
        "name": "Kochi",
        "state": "Kerala",
        "country": "India",
        "latitude": 9.9312,
        "longitude": 76.2673,
        "stations": [
            {"name": "Vytilla Mobility Hub", "code": "COK-VYT-01", "lat": 9.9678, "lng": 76.3194, "elevation": 6.0, "base_pm25": 48},
            {"name": "Eloor Chemical Industrial", "code": "COK-ELR-02", "lat": 10.0650, "lng": 76.3050, "elevation": 8.0, "base_pm25": 65},
        ]
    },
    {
        "name": "Bhubaneswar",
        "state": "Odisha",
        "country": "India",
        "latitude": 20.2961,
        "longitude": 85.8245,
        "stations": [
            {"name": "Patia InfoCity Silicon Hub", "code": "BBI-PAT-01", "lat": 20.3550, "lng": 85.8180, "elevation": 50.0, "base_pm25": 56},
            {"name": "Master Canteen Junction", "code": "BBI-MCJ-02", "lat": 20.2650, "lng": 85.8420, "elevation": 45.0, "base_pm25": 74},
        ]
    },
    {
        "name": "Ranchi",
        "state": "Jharkhand",
        "country": "India",
        "latitude": 23.3441,
        "longitude": 85.3096,
        "stations": [
            {"name": "Albert Ekka Chowk Central", "code": "IXR-AEK-01", "lat": 23.3700, "lng": 85.3250, "elevation": 651.0, "base_pm25": 70},
            {"name": "Khelgaon Sports Complex", "code": "IXR-KHG-02", "lat": 23.3980, "lng": 85.3850, "elevation": 648.0, "base_pm25": 52},
        ]
    },
    {
        "name": "Raipur",
        "state": "Chhattisgarh",
        "country": "India",
        "latitude": 21.2514,
        "longitude": 81.6296,
        "stations": [
            {"name": "Telibandha Marine Drive", "code": "RPR-TLB-01", "lat": 21.2380, "lng": 81.6620, "elevation": 298.0, "base_pm25": 72},
            {"name": "Urla Heavy Industrial Estate", "code": "RPR-URL-02", "lat": 21.3150, "lng": 81.5950, "elevation": 302.0, "base_pm25": 110},
        ]
    },
    {
        "name": "Amritsar",
        "state": "Punjab",
        "country": "India",
        "latitude": 31.6340,
        "longitude": 74.8723,
        "stations": [
            {"name": "Golden Temple Heritage Buffer", "code": "ATQ-GLD-01", "lat": 31.6200, "lng": 74.8765, "elevation": 232.0, "base_pm25": 78},
            {"name": "Civil Lines Mall Road", "code": "ATQ-CVL-02", "lat": 31.6520, "lng": 74.8650, "elevation": 234.0, "base_pm25": 92},
        ]
    },
    {
        "name": "Surat",
        "state": "Gujarat",
        "country": "India",
        "latitude": 21.1702,
        "longitude": 72.8311,
        "stations": [
            {"name": "Ring Road Textile Commerce", "code": "STV-RRD-01", "lat": 21.1890, "lng": 72.8420, "elevation": 15.0, "base_pm25": 74},
            {"name": "Dumas Coastal Road", "code": "STV-DMS-02", "lat": 21.0850, "lng": 72.7150, "elevation": 8.0, "base_pm25": 50},
        ]
    },
    {
        "name": "Nagpur",
        "state": "Maharashtra",
        "country": "India",
        "latitude": 21.1458,
        "longitude": 79.0882,
        "stations": [
            {"name": "Civil Lines Zero Mile", "code": "NAG-ZML-01", "lat": 21.1480, "lng": 79.0810, "elevation": 310.0, "base_pm25": 62},
            {"name": "MIDC Hingna Industrial", "code": "NAG-HNG-02", "lat": 21.1150, "lng": 78.9850, "elevation": 318.0, "base_pm25": 88},
        ]
    },
    {
        "name": "Shimla",
        "state": "Himachal Pradesh",
        "country": "India",
        "latitude": 31.1048,
        "longitude": 77.1734,
        "stations": [
            {"name": "The Ridge Mall Road", "code": "SML-RDG-01", "lat": 31.1048, "lng": 77.1734, "elevation": 2205.0, "base_pm25": 28},
            {"name": "Sanjauli High Altitude Hub", "code": "SML-SNJ-02", "lat": 31.1020, "lng": 77.2020, "elevation": 2240.0, "base_pm25": 32},
        ]
    },
    {
        "name": "Thiruvananthapuram",
        "state": "Kerala",
        "country": "India",
        "latitude": 8.5241,
        "longitude": 76.9366,
        "stations": [
            {"name": "Kariavattom University Campus", "code": "TRV-KRV-01", "lat": 8.5580, "lng": 76.8840, "elevation": 32.0, "base_pm25": 36},
            {"name": "Palayam Secretariat Central", "code": "TRV-PLY-02", "lat": 8.5020, "lng": 76.9530, "elevation": 18.0, "base_pm25": 45},
        ]
    },
    {
        "name": "Coimbatore",
        "state": "Tamil Nadu",
        "country": "India",
        "latitude": 11.0168,
        "longitude": 76.9558,
        "stations": [
            {"name": "SIDCO Industrial Kurichi", "code": "CBE-KRC-01", "lat": 10.9450, "lng": 76.9680, "elevation": 420.0, "base_pm25": 58},
            {"name": "Gandhipuram Bus Transit", "code": "CBE-GND-02", "lat": 11.0180, "lng": 76.9690, "elevation": 412.0, "base_pm25": 52},
        ]
    },
    {
        "name": "Madurai",
        "state": "Tamil Nadu",
        "country": "India",
        "latitude": 9.9252,
        "longitude": 78.1198,
        "stations": [
            {"name": "Meenakshi Heritage Buffer", "code": "IXM-MNK-01", "lat": 9.9195, "lng": 78.1193, "elevation": 136.0, "base_pm25": 54},
            {"name": "Sellur Vaigai North", "code": "IXM-SLR-02", "lat": 9.9410, "lng": 78.1120, "elevation": 134.0, "base_pm25": 62},
        ]
    },
    {
        "name": "Kozhikode",
        "state": "Kerala",
        "country": "India",
        "latitude": 11.2588,
        "longitude": 75.7804,
        "stations": [
            {"name": "Palayam Commercial Sector", "code": "CCJ-PLY-01", "lat": 11.2510, "lng": 75.7890, "elevation": 8.0, "base_pm25": 42},
            {"name": "Calicut Beach Promenade", "code": "CCJ-BCH-02", "lat": 11.2620, "lng": 75.7680, "elevation": 5.0, "base_pm25": 34},
        ]
    },
    {
        "name": "Vijayawada",
        "state": "Andhra Pradesh",
        "country": "India",
        "latitude": 16.5062,
        "longitude": 80.6480,
        "stations": [
            {"name": "Benz Circle Traffic Hub", "code": "BZA-BNZ-01", "lat": 16.4980, "lng": 80.6550, "elevation": 24.0, "base_pm25": 64},
            {"name": "Autonagar Industrial Zone", "code": "BZA-ATG-02", "lat": 16.5020, "lng": 80.6840, "elevation": 22.0, "base_pm25": 82},
        ]
    },
    {
        "name": "Tirupati",
        "state": "Andhra Pradesh",
        "country": "India",
        "latitude": 13.6288,
        "longitude": 79.4192,
        "stations": [
            {"name": "Alipiri Foothills Sanctuary", "code": "TIR-ALP-01", "lat": 13.6520, "lng": 79.3950, "elevation": 180.0, "base_pm25": 38},
            {"name": "Tirupati Central Bus Station", "code": "TIR-CBS-02", "lat": 13.6250, "lng": 79.4280, "elevation": 162.0, "base_pm25": 56},
        ]
    },
    {
        "name": "Mangaluru",
        "state": "Karnataka",
        "country": "India",
        "latitude": 12.9141,
        "longitude": 74.8560,
        "stations": [
            {"name": "Baikampady NMPT Harbor", "code": "IXE-BKP-01", "lat": 12.9480, "lng": 74.8150, "elevation": 12.0, "base_pm25": 66},
            {"name": "Kadri Hills Ecological Park", "code": "IXE-KDR-02", "lat": 12.8850, "lng": 74.8620, "elevation": 45.0, "base_pm25": 38},
        ]
    },
    {
        "name": "Hubballi-Dharwad",
        "state": "Karnataka",
        "country": "India",
        "latitude": 15.3647,
        "longitude": 75.1240,
        "stations": [
            {"name": "Vidyanagar City Center", "code": "HBX-VDN-01", "lat": 15.3720, "lng": 75.1210, "elevation": 670.0, "base_pm25": 55},
            {"name": "Gokul Road Industrial", "code": "HBX-GKL-02", "lat": 15.3520, "lng": 75.0980, "elevation": 665.0, "base_pm25": 72},
        ]
    },
    {
        "name": "Jamshedpur",
        "state": "Jharkhand",
        "country": "India",
        "latitude": 22.8046,
        "longitude": 86.2029,
        "stations": [
            {"name": "Bistupur Tata Steel Zone", "code": "IXW-BST-01", "lat": 22.7950, "lng": 86.1850, "elevation": 165.0, "base_pm25": 85},
            {"name": "Golmuri Industrial Belt", "code": "IXW-GLM-02", "lat": 22.8120, "lng": 86.2250, "elevation": 160.0, "base_pm25": 96},
        ]
    },
    {
        "name": "Dhanbad",
        "state": "Jharkhand",
        "country": "India",
        "latitude": 23.7957,
        "longitude": 86.4304,
        "stations": [
            {"name": "Bank More Commerce Node", "code": "DHN-BNK-01", "lat": 23.7880, "lng": 86.4250, "elevation": 225.0, "base_pm25": 98},
            {"name": "Jharia Mining Air Corridor", "code": "DHN-JHR-02", "lat": 23.7420, "lng": 86.4150, "elevation": 218.0, "base_pm25": 125},
        ]
    },
    {
        "name": "Gwalior",
        "state": "Madhya Pradesh",
        "country": "India",
        "latitude": 26.2183,
        "longitude": 78.1828,
        "stations": [
            {"name": "Maharaj Bada Heritage Area", "code": "GWL-MBD-01", "lat": 26.2050, "lng": 78.1620, "elevation": 210.0, "base_pm25": 88},
            {"name": "Morar Urban Cantonment", "code": "GWL-MRR-02", "lat": 26.2280, "lng": 78.2180, "elevation": 215.0, "base_pm25": 74},
        ]
    },
    {
        "name": "Jabalpur",
        "state": "Madhya Pradesh",
        "country": "India",
        "latitude": 23.1815,
        "longitude": 79.9864,
        "stations": [
            {"name": "Wright Town Commercial", "code": "JLR-WRT-01", "lat": 23.1650, "lng": 79.9320, "elevation": 415.0, "base_pm25": 72},
            {"name": "Madan Mahal Historic Basin", "code": "JLR-MDM-02", "lat": 23.1520, "lng": 79.9080, "elevation": 420.0, "base_pm25": 60},
        ]
    },
    {
        "name": "Kota",
        "state": "Rajasthan",
        "country": "India",
        "latitude": 25.2138,
        "longitude": 75.8648,
        "stations": [
            {"name": "DCM Thermal Industrial Zone", "code": "KTU-DCM-01", "lat": 25.1750, "lng": 75.8350, "elevation": 275.0, "base_pm25": 92},
            {"name": "Aerodrome Circle Vibrant Hub", "code": "KTU-AER-02", "lat": 25.1950, "lng": 75.8520, "elevation": 272.0, "base_pm25": 70},
        ]
    },
    {
        "name": "Jodhpur",
        "state": "Rajasthan",
        "country": "India",
        "latitude": 26.2389,
        "longitude": 73.0243,
        "stations": [
            {"name": "Sojati Gate Old City", "code": "JDH-SJT-01", "lat": 26.2880, "lng": 73.0250, "elevation": 235.0, "base_pm25": 78},
            {"name": "Shastri Nagar Sector 5", "code": "JDH-SHS-02", "lat": 26.2650, "lng": 73.0080, "elevation": 240.0, "base_pm25": 65},
        ]
    },
    {
        "name": "Udaipur",
        "state": "Rajasthan",
        "country": "India",
        "latitude": 24.5854,
        "longitude": 73.7125,
        "stations": [
            {"name": "Chetak Circle Central", "code": "UDR-CHT-01", "lat": 24.5920, "lng": 73.6880, "elevation": 598.0, "base_pm25": 62},
            {"name": "Fatehsagar Lake Clean Belt", "code": "UDR-FTS-02", "lat": 24.6050, "lng": 73.6720, "elevation": 602.0, "base_pm25": 44},
        ]
    },
    {
        "name": "Panaji",
        "state": "Goa",
        "country": "India",
        "latitude": 15.4909,
        "longitude": 73.8278,
        "stations": [
            {"name": "Miramar Coastal Haven", "code": "GOI-MRM-01", "lat": 15.4820, "lng": 73.8090, "elevation": 6.0, "base_pm25": 32},
            {"name": "Kadamba Central Terminus", "code": "GOI-KDM-02", "lat": 15.4980, "lng": 73.8350, "elevation": 8.0, "base_pm25": 46},
        ]
    },
    {
        "name": "Leh",
        "state": "Ladakh",
        "country": "India",
        "latitude": 34.1526,
        "longitude": 77.5770,
        "stations": [
            {"name": "Shanti Stupa Pristine Zone", "code": "IXL-SST-01", "lat": 34.1680, "lng": 77.5850, "elevation": 3520.0, "base_pm25": 16},
            {"name": "Main Market High Valley", "code": "IXL-MKT-02", "lat": 34.1540, "lng": 77.5820, "elevation": 3500.0, "base_pm25": 24},
        ]
    },
    {
        "name": "Gangtok",
        "state": "Sikkim",
        "country": "India",
        "latitude": 27.3389,
        "longitude": 88.6065,
        "stations": [
            {"name": "MG Marg Eco Pedestrian Zone", "code": "IXT-MGM-01", "lat": 27.3310, "lng": 88.6140, "elevation": 1650.0, "base_pm25": 22},
            {"name": "Deorali Forest Canopy Station", "code": "IXT-DRL-02", "lat": 27.3200, "lng": 88.6080, "elevation": 1680.0, "base_pm25": 19},
        ]
    }
]

def generate_synthetic_data(days_back: int = 90) -> pd.DataFrame:
    """
    Generates realistic hourly air quality and meteorological observations
    capturing diurnal cycles (morning/evening peaks), weather variations,
    and city-specific baseline levels.
    """
    random.seed(42)
    np.random.seed(42)

    end_date = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0, tzinfo=None)
    start_date = end_date - timedelta(days=days_back)
    
    date_range = pd.date_range(start=start_date, end=end_date, freq="1h")
    records = []

    for city in INDIAN_CITIES:
        for st in city["stations"]:
            base = st["base_pm25"]

            for dt in date_range:
                hour = dt.hour
                day_of_week = dt.weekday()
                month = dt.month

                # Diurnal traffic/inversion factor:
                if 7 <= hour <= 10:
                    diurnal_factor = 1.35 + 0.15 * math.sin((hour - 7) * math.pi / 3)
                elif 18 <= hour <= 23:
                    diurnal_factor = 1.45 + 0.20 * math.sin((hour - 18) * math.pi / 5)
                elif 12 <= hour <= 16:
                    diurnal_factor = 0.75 # Good afternoon boundary layer dispersion
                else:
                    diurnal_factor = 0.95

                # Weekend traffic reduction
                weekend_factor = 0.88 if day_of_week >= 5 else 1.0

                # Seasonal factor
                if month in [11, 12, 1]:
                    seasonal_factor = 1.6
                elif month in [10, 2]:
                    seasonal_factor = 1.25
                elif month in [7, 8, 9]:
                    seasonal_factor = 0.55
                else:
                    seasonal_factor = 0.9

                # Temperature (°C)
                base_temp = 28.0 - 6.0 * math.cos((month - 1) * math.pi / 6)
                temp = base_temp + 5.0 * math.sin((hour - 8) * math.pi / 12) + np.random.normal(0, 1.2)
                temp = round(max(5.0, min(48.0, temp)), 1)

                # Humidity (%)
                base_humidity = 60.0 + (15.0 if month in [7, 8, 9] else -15.0 if month in [4, 5] else 0.0)
                humidity = base_humidity - 10.0 * math.sin((hour - 8) * math.pi / 12) + np.random.normal(0, 3.0)
                humidity = round(max(15.0, min(95.0, humidity)), 1)

                # Wind speed (km/h)
                wind_speed = 7.0 + 3.0 * math.sin(hour * math.pi / 12) + np.random.normal(0, 1.5)
                wind_speed = round(max(0.5, wind_speed), 1)

                # Rainfall (mm)
                rain_prob = 0.25 if month in [7, 8] else 0.03
                rainfall = round(np.random.exponential(4.0), 1) if np.random.random() < rain_prob else 0.0

                # Meteorological dispersion impact
                weather_clean_factor = 1.0
                if rainfall > 2.0:
                    weather_clean_factor *= 0.5
                if wind_speed > 12.0:
                    weather_clean_factor *= 0.75

                # Pollutants calculation
                pm25 = (base * diurnal_factor * weekend_factor * seasonal_factor * weather_clean_factor) + np.random.normal(0, base * 0.12)
                pm25 = round(max(5.0, pm25), 1)

                pm10 = pm25 * np.random.uniform(1.6, 2.1) + np.random.normal(0, 8.0)
                pm10 = round(max(pm25 + 5.0, pm10), 1)

                no2 = 25.0 * diurnal_factor * weekend_factor + np.random.normal(0, 4.0)
                no2 = round(max(4.0, no2), 1)

                so2 = 12.0 + (15.0 if "Industrial" in st["name"] else 0.0) + np.random.normal(0, 2.5)
                so2 = round(max(2.0, so2), 1)

                co = (0.7 + 0.6 * (diurnal_factor - 0.7)) + np.random.normal(0, 0.1)
                co = round(max(0.1, co), 2)

                o3_factor = max(0.1, math.sin((hour - 6) * math.pi / 12)) if 6 <= hour <= 18 else 0.15
                o3 = 20.0 + 45.0 * o3_factor + np.random.normal(0, 3.0)
                o3 = round(max(5.0, o3), 1)

                # Compute CPCB standard AQI
                readings_dict = {"pm25": pm25, "pm10": pm10, "no2": no2, "so2": so2, "co": co, "o3": o3}
                aqi, category, dominant = calculate_cpcb_aqi(readings_dict)

                records.append({
                    "timestamp": dt,
                    "city": city["name"],
                    "state": city["state"],
                    "station_name": st["name"],
                    "station_code": st["code"],
                    "latitude": st["lat"],
                    "longitude": st["lng"],
                    "elevation": st["elevation"],
                    "pm25": pm25,
                    "pm10": pm10,
                    "no2": no2,
                    "so2": so2,
                    "co": co,
                    "o3": o3,
                    "aqi": aqi,
                    "aqi_category": category,
                    "primary_pollutant": dominant,
                    "temperature": temp,
                    "humidity": humidity,
                    "wind_speed": wind_speed,
                    "rainfall": rainfall,
                    "data_source": "sample_dataset"
                })

    df = pd.DataFrame(records)
    return df

def seed_database(days_back: int = 90, force: bool = False):
    """
    Initializes tables, populates cities and stations, and loads realistic
    historical observations into the SQLite database.
    """
    print("[Seed] Creating database tables...")
    Base.metadata.create_all(bind=engine)
    from app.db.migrations import ensure_schema_migrations
    ensure_schema_migrations(engine)

    db: Session = SessionLocal()
    try:
        station_count = db.query(Station).count()
        total_expected_stations = sum(len(c["stations"]) for c in INDIAN_CITIES)
        if not force and station_count >= total_expected_stations:
            print(f"[Seed] Database already contains {station_count} stations. Skipping seed.")
            return

        print(f"[Seed] Seeding database with {len(INDIAN_CITIES)} Indian cities and {total_expected_stations} monitoring stations...")
        df = generate_synthetic_data(days_back=days_back)

        csv_path = os.path.join(settings.DATASETS_DIR, "indian_cities_air_quality_sample.csv")
        df.to_csv(csv_path, index=False)
        print(f"[Seed] Master CSV exported to: {csv_path}")

        # Insert Cities & Stations
        station_id_map = {}
        for city_data in INDIAN_CITIES:
            city_obj = db.query(City).filter(City.name == city_data["name"]).first()
            if not city_obj:
                city_obj = City(
                    name=city_data["name"],
                    state=city_data["state"],
                    country=city_data["country"],
                    latitude=city_data["latitude"],
                    longitude=city_data["longitude"]
                )
                db.add(city_obj)
                db.flush()

            for st_data in city_data["stations"]:
                st_obj = db.query(Station).filter(Station.code == st_data["code"]).first()
                if not st_obj:
                    st_obj = Station(
                        city_id=city_obj.id,
                        name=st_data["name"],
                        code=st_data["code"],
                        latitude=st_data["lat"],
                        longitude=st_data["lng"],
                        elevation=st_data["elevation"],
                        is_active=True
                    )
                    db.add(st_obj)
                    db.flush()
                station_id_map[st_data["code"]] = st_obj.id

        db.commit()

        # Batch insert observations for newly added stations
        print(f"[Seed] Ingesting {len(df)} multi-city observation records...")
        batch_size = 2500
        records_to_insert = []
        
        # Check existing station timestamps
        existing_keys = set(
            db.query(AirQualityObservation.station_id, AirQualityObservation.timestamp).all()
        )

        for _, row in df.iterrows():
            st_id = station_id_map.get(row["station_code"])
            if not st_id:
                continue

            ts = pd.to_datetime(row["timestamp"]).to_pydatetime()
            if (st_id, ts) in existing_keys:
                continue

            obs = AirQualityObservation(
                station_id=st_id,
                timestamp=ts,
                pm25=float(row["pm25"]),
                pm10=float(row["pm10"]),
                no2=float(row["no2"]),
                so2=float(row["so2"]),
                co=float(row["co"]),
                o3=float(row["o3"]),
                aqi=float(row["aqi"]),
                aqi_category=str(row["aqi_category"]),
                primary_pollutant=str(row["primary_pollutant"]),
                temperature=float(row["temperature"]),
                humidity=float(row["humidity"]),
                wind_speed=float(row["wind_speed"]),
                rainfall=float(row["rainfall"]),
                data_source="sample_dataset"
            )
            records_to_insert.append(obs)
            existing_keys.add((st_id, ts))

            if len(records_to_insert) >= batch_size:
                db.bulk_save_objects(records_to_insert)
                db.commit()
                records_to_insert = []

        if records_to_insert:
            db.bulk_save_objects(records_to_insert)
            db.commit()

        # Seed initial smart alert records
        latest_severe = db.query(AirQualityObservation).filter(AirQualityObservation.aqi >= 301).order_by(AirQualityObservation.timestamp.desc()).limit(8).all()
        for obs in latest_severe:
            st = db.query(Station).filter(Station.id == obs.station_id).first()
            alert = AlertRecord(
                station_id=obs.station_id,
                city_name=st.city.name if st.city else "Unknown",
                station_name=st.name,
                severity="Critical" if obs.aqi >= 401 else "Danger",
                alert_type="ObservedThreshold",
                pollutant=obs.primary_pollutant.upper(),
                measured_value=obs.aqi,
                threshold_value=300.0,
                message=f"Severe air pollution detected at {st.name} with AQI reaching {obs.aqi:.0f} ({obs.aqi_category}). Vulnerable citizens must stay indoors.",
                triggered_at=obs.timestamp,
                is_acknowledged=False
            )
            db.add(alert)
        db.commit()

        total_stations = db.query(Station).count()
        total_obs = db.query(AirQualityObservation).count()
        seed_default_users(db)
        print(f"[Seed] Successfully seeded {total_stations} stations and {total_obs} total observations across India!")

    except Exception as e:
        db.rollback()
        print(f"[Seed] Error: {e}")
        raise
    finally:
        db.close()


def seed_default_users(db: Session) -> None:
    """Idempotently seed default admin and citizen accounts for multi-user RBAC."""
    admin = db.query(User).filter(User.email == "admin@airguard.ai").first()
    if admin is None:
        admin = User(
            email="admin@airguard.ai",
            full_name="AirGuard System Administrator",
            hashed_password=hash_password("Admin@123"),
            role="admin",
            is_active=True,
            preferred_city="Delhi",
            alert_aqi_threshold=200.0,
            email_alerts_enabled=True,
        )
        db.add(admin)
        db.flush()
        db.add(UserFavoriteCity(user_id=admin.id, city_name="Delhi"))

    citizen = db.query(User).filter(User.email == "citizen@airguard.ai").first()
    if citizen is None:
        citizen = User(
            email="citizen@airguard.ai",
            full_name="Aarav Sharma",
            hashed_password=hash_password("Citizen@123"),
            role="citizen",
            is_active=True,
            preferred_city="Bengaluru",
            alert_aqi_threshold=150.0,
            email_alerts_enabled=True,
        )
        db.add(citizen)
        db.flush()
        for city_name in ["Delhi", "Mumbai", "Bengaluru"]:
            db.add(UserFavoriteCity(user_id=citizen.id, city_name=city_name))

    db.commit()

if __name__ == "__main__":
    force_run = "--force" in sys.argv
    seed_database(days_back=90, force=force_run)
