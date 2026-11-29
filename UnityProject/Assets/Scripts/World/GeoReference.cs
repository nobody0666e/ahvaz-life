using System;
using UnityEngine;

namespace AhvazLife.World
{
    /// <summary>
    /// Converts OSM longitude/latitude coordinates into Unity X/Z coordinates
    /// using a local equirectangular approximation around a fixed origin.
    /// This is suitable for the project's city-scale play area, not global mapping.
    /// </summary>
    [Serializable]
    public sealed class GeoReference
    {
        private const double EarthRadiusMeters = 6378137.0;

        [SerializeField] private double originLatitude = 31.3183;
        [SerializeField] private double originLongitude = 48.6706;
        [SerializeField] private float worldUnitsPerMeter = 1f;

        public double OriginLatitude => originLatitude;
        public double OriginLongitude => originLongitude;
        public float WorldUnitsPerMeter => worldUnitsPerMeter;

        public GeoReference()
        {
        }

        public GeoReference(double latitude, double longitude, float unitsPerMeter = 1f)
        {
            SetOrigin(latitude, longitude, unitsPerMeter);
        }

        public void SetOrigin(double latitude, double longitude, float unitsPerMeter = 1f)
        {
            if (latitude < -90.0 || latitude > 90.0)
                throw new ArgumentOutOfRangeException(nameof(latitude));
            if (longitude < -180.0 || longitude > 180.0)
                throw new ArgumentOutOfRangeException(nameof(longitude));
            if (float.IsNaN(unitsPerMeter) || float.IsInfinity(unitsPerMeter) || unitsPerMeter <= 0f)
                throw new ArgumentOutOfRangeException(nameof(unitsPerMeter));

            originLatitude = latitude;
            originLongitude = longitude;
            worldUnitsPerMeter = unitsPerMeter;
        }

        /// <summary>
        /// Maps longitude to Unity X (east) and latitude to Unity Z (north).
        /// Unity Y is left for elevation.
        /// </summary>
        public Vector3 ToUnity(double latitude, double longitude, double elevationMeters = 0.0)
        {
            if (latitude < -90.0 || latitude > 90.0)
                throw new ArgumentOutOfRangeException(nameof(latitude));
            if (longitude < -180.0 || longitude > 180.0)
                throw new ArgumentOutOfRangeException(nameof(longitude));

            double latitudeRadians = originLatitude * Math.PI / 180.0;
            double metersPerDegreeLatitude = Math.PI * EarthRadiusMeters / 180.0;
            double metersPerDegreeLongitude = metersPerDegreeLatitude * Math.Cos(latitudeRadians);

            double eastMeters = (longitude - originLongitude) * metersPerDegreeLongitude;
            double northMeters = (latitude - originLatitude) * metersPerDegreeLatitude;

            return new Vector3(
                (float)(eastMeters * worldUnitsPerMeter),
                (float)(elevationMeters * worldUnitsPerMeter),
                (float)(northMeters * worldUnitsPerMeter));
        }

        /// <summary>
        /// Converts Unity X/Z coordinates back to longitude/latitude.
        /// </summary>
        public Vector2 ToLatitudeLongitude(Vector3 unityPosition)
        {
            double latitudeRadians = originLatitude * Math.PI / 180.0;
            double metersPerDegreeLatitude = Math.PI * EarthRadiusMeters / 180.0;
            double metersPerDegreeLongitude = metersPerDegreeLatitude * Math.Cos(latitudeRadians);

            if (Math.Abs(metersPerDegreeLongitude) < 1e-9)
                throw new InvalidOperationException("Longitude conversion is undefined near the poles.");

            double eastMeters = unityPosition.x / worldUnitsPerMeter;
            double northMeters = unityPosition.z / worldUnitsPerMeter;

            double longitude = originLongitude + eastMeters / metersPerDegreeLongitude;
            double latitude = originLatitude + northMeters / metersPerDegreeLatitude;

            return new Vector2((float)latitude, (float)longitude);
        }
    }
}
