// SMUI-TKT-7: the passkey flows against the real @simplewebauthn/browser.
// The other Login tests replace the package with vi.mock, so they cannot see a
// change of its interface. Here only the browser's WebAuthn API is fake: each
// test checks what the package passes to navigator.credentials and what it
// gives back to the /auth/webauthn/* endpoints, through the three call sites
// (Login "Use a passkey", the Login post-code offer, ProfileCard Passkeys).
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import Login from '../Login.tsx'
import { ProfileCard } from '../ProfileCard.tsx'

vi.mock('../usePortalConfig.jsx', function() {
  return {
    usePortalConfig: function() { return { config: null } },
  }
})

vi.mock('../dark-mode', function() {
  return {
    isDarkMode: function() { return false },
    themedMarkFromLogoUrl: function() { return null },
    applyResolvedThemeAttr: function() {},
  }
})

var API = 'https://api.sprintmode.ai'

// Bytes as the authenticator hands them over, and back to text.
function bytes(value) { return new TextEncoder().encode(value).buffer }
function text(buffer) { return new TextDecoder().decode(buffer) }
// Base64 '+/+/AQ==': the JSON must carry the URL-safe, unpadded form.
var URL_UNSAFE_BYTES = [251, 255, 191, 1]

var AUTHENTICATION_OPTIONS = {
  challenge: 'bG9naW4tY2hhbGxlbmdl', // login-challenge
  rpId: 'sprintmode.ai',
  allowCredentials: [{ id: 'cGFzc2tleS0x', type: 'public-key', transports: ['internal', 'hybrid'] }], // passkey-1
  userVerification: 'preferred',
  timeout: 60000,
}

var AUTHENTICATION_JSON = {
  id: 'cGFzc2tleS0x',
  rawId: 'cGFzc2tleS0x',
  response: {
    authenticatorData: 'YXV0aC1kYXRh', // auth-data
    clientDataJSON: 'eyJ0eXBlIjoid2ViYXV0aG4uZ2V0In0', // {"type":"webauthn.get"}
    signature: '-_-_AQ',
    userHandle: 'dXNlci0x', // user-1
  },
  type: 'public-key',
  clientExtensionResults: {},
  authenticatorAttachment: 'platform',
}

var REGISTRATION_OPTIONS = {
  challenge: 'cmVnaXN0ZXItY2hhbGxlbmdl', // register-challenge
  rp: { id: 'sprintmode.ai', name: 'Sprint Mode' },
  user: { id: 'dXNlci0x', name: 'pat@example.com', displayName: 'Pat Example' }, // user-1
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
  excludeCredentials: [{ id: 'cGFzc2tleS0w', type: 'public-key', transports: ['internal'] }], // passkey-0
  authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  attestation: 'none',
}

var REGISTRATION_JSON = {
  id: 'cGFzc2tleS0y',
  rawId: 'cGFzc2tleS0y', // passkey-2
  response: {
    attestationObject: 'YXR0ZXN0YXRpb24', // attestation
    clientDataJSON: 'eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIn0', // {"type":"webauthn.create"}
    transports: ['internal', 'hybrid'],
    publicKeyAlgorithm: -7,
    publicKey: 'cHVibGljLWtleQ', // public-key
    authenticatorData: 'YXV0aC1kYXRh', // auth-data
  },
  type: 'public-key',
  clientExtensionResults: { credProps: { rk: true } },
  authenticatorAttachment: 'platform',
}

function assertion() {
  return {
    id: 'cGFzc2tleS0x',
    rawId: bytes('passkey-1'),
    type: 'public-key',
    authenticatorAttachment: 'platform',
    response: {
      authenticatorData: bytes('auth-data'),
      clientDataJSON: bytes('{"type":"webauthn.get"}'),
      signature: new Uint8Array(URL_UNSAFE_BYTES).buffer,
      userHandle: bytes('user-1'),
    },
    getClientExtensionResults: function() { return {} },
  }
}

function attestation() {
  return {
    id: 'cGFzc2tleS0y',
    rawId: bytes('passkey-2'),
    type: 'public-key',
    authenticatorAttachment: 'platform',
    response: {
      attestationObject: bytes('attestation'),
      clientDataJSON: bytes('{"type":"webauthn.create"}'),
      getTransports: function() { return ['internal', 'hybrid'] },
      getPublicKeyAlgorithm: function() { return -7 },
      getPublicKey: function() { return bytes('public-key') },
      getAuthenticatorData: function() { return bytes('auth-data') },
    },
    getClientExtensionResults: function() { return { credProps: { rk: true } } },
  }
}

// installAuthenticator gives jsdom the WebAuthn API that the package reads:
// a PublicKeyCredential constructor and navigator.credentials with the given
// get/create mocks. afterEach removes both.
function installAuthenticator(credentials) {
  vi.stubGlobal('PublicKeyCredential', function() {})
  Object.defineProperty(navigator, 'credentials', { value: credentials, configurable: true })
  return credentials
}

// stubApi answers each API path from `routes`: a JSON body, or a function of
// the request init that returns one. A path with no route answers 404.
function stubApi(routes) {
  var fetchMock = vi.fn(function(url, init) {
    var route = routes[String(url).replace(API, '')]
    var body = typeof route === 'function' ? route(init) : route
    return Promise.resolve({
      ok: body !== undefined,
      status: body === undefined ? 404 : 200,
      json: function() { return Promise.resolve(body === undefined ? { ok: false } : body) },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function sentBody(fetchMock, path) {
  var call = fetchMock.mock.calls.find(function(c) { return String(c[0]) === API + path })
  return call ? JSON.parse(call[1].body) : undefined
}

function cancelled(name) {
  return vi.fn().mockRejectedValue(new window.DOMException('The ceremony did not finish.', name))
}

// The package turns the base64url options into bytes for create(), and the
// attestation into base64url JSON for /auth/webauthn/register/verify.
function expectRegistrationRoundTrip(create, fetchMock) {
  expect(create).toHaveBeenCalledTimes(1)
  var publicKey = create.mock.calls[0][0].publicKey
  expect(text(publicKey.challenge)).toBe('register-challenge')
  expect(text(publicKey.user.id)).toBe('user-1')
  expect(publicKey.user.name).toBe('pat@example.com')
  expect(publicKey.excludeCredentials.map(function(c) { return [text(c.id), c.type, c.transports] }))
    .toEqual([['passkey-0', 'public-key', ['internal']]])
  expect(create.mock.calls[0][0].signal).toBeInstanceOf(AbortSignal)
  expect(sentBody(fetchMock, '/auth/webauthn/register/verify')).toEqual({ response: REGISTRATION_JSON })
}

afterEach(function() {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete navigator.credentials
  window.location.hash = ''
})

describe('Login "Use a passkey" with the real @simplewebauthn/browser', function() {
  it('signs in: the options reach get() as bytes and the assertion reaches login/verify as base64url', async function() {
    var credentials = installAuthenticator({ get: vi.fn().mockResolvedValue(assertion()) })
    // A fragment redirect: jsdom performs it, so the test can see it.
    var fetchMock = stubApi({
      '/auth/webauthn/login/options': { ok: true, options: AUTHENTICATION_OPTIONS },
      '/auth/webauthn/login/verify': { ok: true, redirect_url: '#signed-in' },
    })
    render(<Login authBase={API} portal="admin" />)

    fireEvent.click(await screen.findByText(/use a passkey/i))

    await waitFor(function() { expect(window.location.hash).toBe('#signed-in') })
    var getOptions = credentials.get.mock.calls[0][0]
    expect(text(getOptions.publicKey.challenge)).toBe('login-challenge')
    expect(getOptions.publicKey.rpId).toBe('sprintmode.ai')
    expect(getOptions.publicKey.allowCredentials.map(function(c) { return [text(c.id), c.type, c.transports] }))
      .toEqual([['passkey-1', 'public-key', ['internal', 'hybrid']]])
    expect(getOptions.mediation).toBeUndefined()
    expect(getOptions.signal).toBeInstanceOf(AbortSignal)
    var verifyBody = sentBody(fetchMock, '/auth/webauthn/login/verify')
    expect(verifyBody.response).toEqual(AUTHENTICATION_JSON)
    expect(verifyBody.portal).toBe('admin')
  })

  it('shows the passkey miss and posts nothing to login/verify when the person cancels', async function() {
    installAuthenticator({ get: cancelled('NotAllowedError') })
    var fetchMock = stubApi({ '/auth/webauthn/login/options': { ok: true, options: AUTHENTICATION_OPTIONS } })
    render(<Login authBase={API} portal="admin" />)

    fireEvent.click(await screen.findByText(/use a passkey/i))

    expect(await screen.findByText("We couldn't find a passkey for this device.")).toBeTruthy()
    expect(sentBody(fetchMock, '/auth/webauthn/login/verify')).toBeUndefined()
  })
})

describe('Login post-code passkey offer with the real @simplewebauthn/browser', function() {
  it('creates a passkey: the options reach create() as bytes and the attestation reaches register/verify', async function() {
    var credentials = installAuthenticator({ create: vi.fn().mockResolvedValue(attestation()) })
    var fetchMock = stubApi({
      '/auth/magic': { ok: true },
      '/auth/verify-code': { ok: true, redirect_url: '/dashboard' },
      '/auth/webauthn/credentials': { ok: true, credentials: [] },
      '/auth/webauthn/register/options': { ok: true, options: REGISTRATION_OPTIONS },
      '/auth/webauthn/register/verify': { ok: true },
    })
    render(<Login authBase={API} portal="admin" />)
    fireEvent.change(screen.getByPlaceholderText('you@company.com'), { target: { value: 'pat@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /send code/i }))
    fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '482915' } })
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }))

    fireEvent.click(await screen.findByRole('button', { name: 'Create a passkey' }))

    expect(await screen.findByText(/Next time, choose Use a passkey/)).toBeTruthy()
    expectRegistrationRoundTrip(credentials.create, fetchMock)
  })
})

describe('ProfileCard Passkeys with the real @simplewebauthn/browser', function() {
  function stubProfileApi(extra) {
    var registered = false
    return stubApi(Object.assign({
      '/api/profile': { ok: true, profile: { full_name: 'Pat Example', email: 'pat@example.com' } },
      '/auth/webauthn/credentials': function() {
        return { ok: true, credentials: registered ? [{ id: 'cGFzc2tleS0y', device_label: 'MacBook Pro' }] : [] }
      },
      '/auth/webauthn/register/options': { ok: true, options: REGISTRATION_OPTIONS },
      '/auth/webauthn/register/verify': function() { registered = true; return { ok: true } },
    }, extra))
  }

  async function clickCreate() {
    var button = await screen.findByRole('button', { name: 'Create a passkey' })
    fireEvent.click(button)
    return button
  }

  it('creates a passkey and lists it: the attestation reaches register/verify as base64url', async function() {
    var credentials = installAuthenticator({ create: vi.fn().mockResolvedValue(attestation()) })
    var fetchMock = stubProfileApi()
    render(<ProfileCard apiBase={API} />)

    await clickCreate()

    expect(await screen.findByText('MacBook Pro')).toBeTruthy()
    expectRegistrationRoundTrip(credentials.create, fetchMock)
  })

  it('shows no error when the person cancels the OS sheet (NotAllowedError)', async function() {
    var credentials = installAuthenticator({ create: cancelled('NotAllowedError') })
    var fetchMock = stubProfileApi()
    render(<ProfileCard apiBase={API} />)

    var button = await clickCreate()

    await waitFor(function() { expect(credentials.create).toHaveBeenCalled() })
    await waitFor(function() { expect(button.disabled).toBe(false) })
    expect(screen.queryByText("Couldn't create the passkey. Try again.")).toBeNull()
    expect(sentBody(fetchMock, '/auth/webauthn/register/verify')).toBeUndefined()
  })

  it('shows the error when the authenticator refuses for another reason (InvalidStateError)', async function() {
    installAuthenticator({ create: cancelled('InvalidStateError') })
    stubProfileApi()
    render(<ProfileCard apiBase={API} />)

    await clickCreate()

    expect(await screen.findByText("Couldn't create the passkey. Try again.")).toBeTruthy()
  })
})
