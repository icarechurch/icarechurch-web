function createNoisyImageBlob(win, width, height, mimeType = "image/png") {
  return new Cypress.Promise((resolve) => {
    const canvas = win.document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;

    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = seed & 255;
      data[i + 1] = (seed >>> 8) & 255;
      data[i + 2] = (seed >>> 16) & 255;
      data[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
    canvas.toBlob((blob) => resolve(blob), mimeType, 0.95);
  });
}

function getPayloadByteLength(req) {
  const headerLength = Number(req.headers["content-length"]);
  if (Number.isFinite(headerLength) && headerLength > 0) {
    return headerLength;
  }

  if (req.body instanceof ArrayBuffer) {
    return req.body.byteLength;
  }

  if (typeof req.body === "string") {
    return new Blob([req.body]).size;
  }

  return 0;
}

describe("Admin image upload compression", () => {
  beforeEach(() => {
    const adminUser = {
      id: "admin-user-1",
      aud: "authenticated",
      role: "authenticated",
      email: "admin@icarecenter.org",
      app_metadata: { provider: "email" },
      user_metadata: { full_name: "Admin User" },
    };

    const fakeJwt = [
      btoa(JSON.stringify({ alg: "HS256", typ: "JWT" })),
      btoa(
        JSON.stringify({
          sub: adminUser.id,
          email: adminUser.email,
          role: "authenticated",
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ),
      "signature",
    ].join(".");

    cy.intercept("OPTIONS", "**/functions/v1/**", {
      statusCode: 204,
      headers: {
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-origin": "*",
      },
    });

    cy.intercept("POST", "**/auth/v1/token*", {
      statusCode: 200,
      body: {
        access_token: fakeJwt,
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "refresh-token-1",
        user: adminUser,
      },
    }).as("authSignIn");

    cy.intercept("GET", "**/auth/v1/user", {
      statusCode: 200,
      body: adminUser,
    });

    cy.intercept("POST", "**/functions/v1/user-data", (req) => {
      const { resource, operation } = req.body || {};
      if (resource === "roles" && operation === "get") {
        req.reply({ body: { data: "admin" } });
        return;
      }
      if (resource === "permissions" && operation === "allowed-tabs") {
        req.reply({
          body: {
            data: [
              "analytics",
              "ministries",
              "events",
              "sermons",
              "services",
              "church-info",
              "gallery",
              "giving",
              "users",
              "logs",
              "profile",
            ],
          },
        });
        return;
      }
      req.reply({ body: { data: [] } });
    });

    cy.intercept("POST", "**/functions/v1/content-data", (req) => {
      const { resource, operation } = req.body || {};
      if (resource === "gallery" && operation === "create") {
        req.reply({
          body: {
            data: {
              id: "gallery-new-1",
              title: req.body?.input?.title || "Test Photo",
              description: req.body?.input?.description || null,
              image_url: req.body?.input?.image_url || "",
              created_at: new Date().toISOString(),
            },
          },
        });
        return;
      }
      if (resource === "church-info" && operation === "get") {
        req.reply({
          body: {
            data: {
              id: "church-info-1",
              church_name: "I Care Center",
              address: "Olongapo City",
              city: "Olongapo",
              state: "Zambales",
              zip: "2200",
              phone: "",
              email: "info@icarecenter.org",
              office_hours: "",
              fallback_stream_url: "",
            },
          },
        });
        return;
      }
      if (resource === "giving" && operation === "get") {
        req.reply({
          body: {
            data: {
              id: "giving-1",
              gcash_qr_url: null,
              donation_platform_name: "Online Giving",
              donation_platform_url: "",
            },
          },
        });
        return;
      }
      if (resource === "event-popup" && operation === "get") {
        req.reply({
          body: {
            data: { id: "popup-1", event_id: null, is_enabled: false },
          },
        });
        return;
      }
      req.reply({ body: { data: [] } });
    });

    cy.intercept("POST", "**/functions/v1/analytics-data", {
      body: {
        data: {
          summary: {
            totalVisits: 0,
            uniqueVisitors: 0,
            todayVisits: 0,
            monthVisits: 0,
          },
          dailyVisits: [],
          pagePopularity: [],
          recentVisits: [],
        },
      },
    });

    cy.intercept("POST", "**/functions/v1/activity-logs", {
      body: { data: [] },
    });

    cy.visit("/auth");
    cy.get('input[type="email"]').type("admin@icarecenter.org");
    cy.get('input[type="password"]').type("password123");
    cy.contains("button", "Sign In").click();
    cy.wait("@authSignIn");
    cy.url({ timeout: 10_000 }).should("include", "/admin");
    cy.contains("Admin Dashboard", { timeout: 10_000 }).should("be.visible");
  });

  it("compresses gallery and event uploads to 1-3KB while keeping GCash QR uncompressed", () => {
    cy.intercept("POST", "**/storage/v1/object/gallery/*", (req) => {
      const payloadBytes = getPayloadByteLength(req);
      expect(payloadBytes).to.be.greaterThan(0);
      expect(payloadBytes).to.be.at.most(3072 + 512);
      expect(req.url).to.match(/\.(webp|jpg)$/u);
      req.reply({
        statusCode: 200,
        body: { Key: "gallery/compressed.webp" },
      });
    }).as("uploadGallery");

    cy.intercept("POST", "**/storage/v1/object/church-images/events/*", (req) => {
      const payloadBytes = getPayloadByteLength(req);
      expect(payloadBytes).to.be.greaterThan(0);
      expect(payloadBytes).to.be.at.most(3072 + 512);
      expect(req.url).to.match(/\.(webp|jpg)$/u);
      req.reply({
        statusCode: 200,
        body: { Key: "church-images/events/compressed.webp" },
      });
    }).as("uploadEvent");

    cy.intercept("POST", "**/storage/v1/object/church-images/giving/*", (req) => {
      const payloadBytes = getPayloadByteLength(req);
      expect(payloadBytes).to.be.greaterThan(10_000);
      expect(req.url).to.match(/\.png$/u);
      req.reply({
        statusCode: 200,
        body: { Key: "church-images/giving/qr.png" },
      });
    }).as("uploadGivingQr");

    cy.window()
      .then((win) =>
        createNoisyImageBlob(win, 600, 450, "image/png").then((blob) =>
          blob.arrayBuffer().then((buffer) => ({
            size: blob.size,
            contents: Cypress.Buffer.from(buffer),
          })),
        ),
      )
      .then(({ size, contents }) => {
        expect(size).to.be.greaterThan(50_000);

        // 1. Gallery upload must compress image to 1-3KB before upload
        cy.contains("button, a, span", "Gallery").click();
        cy.contains("button", "Add Image").click();
        cy.get("#title").type("Youth Fellowship");
        cy.get("#image").selectFile(
          {
            contents,
            fileName: "youth-fellowship.png",
            mimeType: "image/png",
          },
          { force: true },
        );
        cy.contains("button", "Upload").click();
        cy.wait("@uploadGallery");

        // 2. Events ImageUpload must compress image to 1-3KB before upload
        cy.contains("button, a, span", "Events").click();
        cy.contains("button", "Add Event").click();
        cy.get('input[type="file"][accept="image/*"]').selectFile(
          {
            contents,
            fileName: "event-banner.png",
            mimeType: "image/png",
          },
          { force: true },
        );
        cy.wait("@uploadEvent");
        cy.get("body").type("{esc}");

        // 3. Giving GCash QR ImageUpload must NOT compress QR code
        cy.contains("button, a, span", "Giving").click();
        cy.get('input[type="file"][accept="image/*"]').selectFile(
          {
            contents,
            fileName: "gcash-qr.png",
            mimeType: "image/png",
          },
          { force: true },
        );
        cy.wait("@uploadGivingQr");
      });
  });
});
